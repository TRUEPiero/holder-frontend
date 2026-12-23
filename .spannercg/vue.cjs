// Extend a scip-typescript 0.6.2 index with source-mapped Vue documents.
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')
const vue = require('@vue/language-core')
const { proxyCreateProgram } = require('@volar/typescript/lib/node/proxyCreateProgram')
const tools = createRequire(path.resolve(process.argv[2], 'package.json'))
const ts = tools('typescript')
const { create, fromBinary, toBinary } = tools('@bufbuild/protobuf')
const { DocumentSchema, IndexSchema, PositionEncoding } = require(path.resolve(process.argv[2], '@scip-code/scip'))
const load = name => tools('@sourcegraph/scip-typescript/dist/src/' + name + '.js')[name]
const FileIndexer = load('FileIndexer'), Input = load('Input'), Packages = load('Packages')
const root = process.cwd().replaceAll('\\', '/')
const index = fromBinary(IndexSchema, fs.readFileSync('.spannercg/index.scip'))
const config = vue.createParsedCommandLine(ts, ts.sys, root + '/tsconfig.json')
const files = ts.sys.readDirectory(root + '/app', ['.vue'])
if (!files.length || index.documents.some(d => d.relativePath.endsWith('.vue'))) throw Error('Expected fresh TypeScript index and Vue sources')
let language
const compile = proxyCreateProgram(ts, ts.createProgram, (_, {options}) => ({
  languagePlugins: [vue.createVueLanguagePlugin(ts, options, config.vueOptions, id => id)],
  setup(value) { language = value }
}))
const options = {...config.options, allowNonTsExtensions: true, noEmit: true}
const program = compile({rootNames: [...new Set([...config.fileNames, ...files, root + '/.nuxt/nuxt.d.ts'])], options, host: ts.createCompilerHost(options, true)})
const checker = program.getTypeChecker()
const packages = new Packages(root), cache = new Map(), constructors = new Map(), infos = new Map()
const sources = files.map(file => {
  const source = program.getSourceFile(file)
  const script = language.scripts.get(file)
  const code = script.generated.languagePlugin.typescript.getServiceScript(script.generated.root).code
  const map = language.maps.get(code, script)
  const text = script.snapshot.getText(0, script.snapshot.getLength())
  const offset = source.text.length - code.snapshot.getLength()
  const lines = ts.computeLineStarts(text)
  const pos = n => ts.computeLineAndCharacterOfPosition(lines, n)
  function span(a, b) {
    const start = pos(a), end = pos(b)
    return start.line === end.line ? [start.line,start.character,end.character] :
      [start.line,start.character,end.line,end.character]
  }
  infos.set(source, {
    originalText: text, fileName: file, language: 'vue', isSvelte: false,
    declarationSymbol() {}, releaseCaches() {},
    range(node) {
      if (node === source) return span(0, text.length)
      const a = node.getStart(source) - offset, b = node.end - offset
      for (const [left,right] of map.toSourceRange(a,b,false)) {
        if (right > left && left >= 0 && right <= text.length &&
            text.slice(left,right) === source.text.slice(a+offset,b+offset)) return span(left,right)
      }
    }
  })
  return source
})
let refs = 0, template = 0, covered = 0
for (const source of sources) {
  const info = infos.get(source)
  const relativePath = path.relative(root,source.fileName).replaceAll('\\','/')
  const doc = create(DocumentSchema, {relativePath, language:'vue',
    positionEncoding: PositionEncoding.UTF16CodeUnitOffsetFromLineStart})
  new FileIndexer(checker, {cwd:root, projectRoot:root}, new Input(source.fileName,info.originalText),
    doc,cache,constructors,packages,source,info,infos,s=>s).index()
  const unique = new Map()
  for (const o of doc.occurrences) {
    if (!o.range.length || o.symbol.includes('__VLS')) continue
    const key = o.range.join(':')+' '+o.symbol
    if (!unique.has(key) || o.symbolRoles & 1) unique.set(key,o)
  }
  doc.occurrences = [...unique.values()]
  const definitions = new Set(doc.occurrences.filter(o=>o.symbolRoles & 1).map(o=>o.symbol))
  doc.symbols = doc.symbols.filter(s=>definitions.has(s.symbol))
  const uses = doc.occurrences.filter(o=>!(o.symbolRoles & 1))
  // Vue permits either block order. Reject references outside source blocks.
  const blocks = require('vue/compiler-sfc').parse(info.originalText, {filename:relativePath}).descriptor
  const inside = (o,block) => block && o.range[0]+1 >= block.loc.start.line &&
    o.range[0]+1 <= block.loc.end.line
  if (uses.some(o => ![blocks.template,blocks.script,blocks.scriptSetup].some(b=>inside(o,b)))) {
    throw Error('Unmapped Vue reference in ' + relativePath)
  }
  const inTemplate = uses.filter(o=>inside(o,blocks.template))
  if (!uses.length) {console.warn('Skipped',relativePath); continue}
  refs += uses.length
  template += inTemplate.length
  if (inTemplate.length) covered++
  index.documents.push(doc)
}
console.log({vue:files.length,refs,template,covered,documents:index.documents.length})
if (!template) throw Error('No mapped template references')
fs.writeFileSync('.spannercg/vue.scip',toBinary(IndexSchema,index))

