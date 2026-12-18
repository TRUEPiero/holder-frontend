import { readdirSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'
import { expect, test } from 'vitest'
import ts from 'typescript'

function check(files: Map<string, string>) {
    const active = new Set<string>()
    const done = new Set<string>()
    const slice = (path: string) => path.match(/^components\/(widgets|features|entities)\/[^/]+/)?.[0]
    function visit(file: string) {
        if (active.has(file)) throw Error('Cycle: ' + [...active, file].join(' -> '))
        if (done.has(file)) return
        active.add(file)
        const content = files.get(file) ?? ''
        const script = file.endsWith('.vue') ? content.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? '' : content
        for (const { fileName } of ts.preProcessFile(script).importedFiles) {
            if (!fileName.startsWith('.') && !fileName.startsWith('~/')) continue
            const path = fileName.startsWith('~/') ? fileName.slice(2) : posix.join(posix.dirname(file), fileName)
            const target = slice(path)
            if (target && slice(file) !== target && path !== target) {
                throw Error('Private import: ' + file + ' -> ' + path)
            }
            const resolved = [path, path + '.ts', path + '/index.ts', path.replace(/\.js$/, '.ts')]
                .find(key => files.has(key))
            if (resolved) visit(resolved)
        }
        active.delete(file)
        done.add(file)
    }
    for (const file of files.keys()) visit(file)
}

test('T17 public slice imports and acyclic source graph', () => {
    const files = readdirSync('app', { recursive: true, encoding: 'utf8' })
        .filter(path => /\.(ts|vue)$/.test(path))
        .map(path => path.replaceAll('\\', '/'))
    check(new Map(files.map(path => [path, readFileSync('app/' + path, 'utf8')])))
    expect(() => check(new Map([
        ['a.ts', "import './b'"], ['b.ts', "import './a'"]
    ]))).toThrow('Cycle')
    expect(() => check(new Map([
        ['pages/list.vue', "<script setup>import '~/components/entities/project/api/delete'</script>"]
    ]))).toThrow('Private import')
})
