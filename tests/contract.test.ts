import { resolve } from 'node:path'
import ts from 'typescript'
import { expect, test } from 'vitest'

// Compile a consumer against the actual project DTO without adding a broken
// source file to Nuxt or loading the backend entrypoint at runtime.
test('T18 rejects a numeric balance while accepting the string contract', () => {
    const path = resolve('contract-probe.ts').replaceAll('\\', '/')
    const options: ts.CompilerOptions = {
        strict: true, noEmit: true, types: [], target: ts.ScriptTarget.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler, module: ts.ModuleKind.ESNext
    }
    const host = ts.createCompilerHost(options)
    const original = host.getSourceFile
    const fixture = ts.createSourceFile(path, [
        "import type { Project } from './app/components/entities/project/model/types'",
        "const valid: Project['balance'] = '12.30'",
        "const invalid: Project['balance'] = 12.30",
        "import type { User } from './app/components/entities/user/model/types'",
        "const validId: User['id'] = 7",
        "const invalidId: User['id'] = '7'"
    ].join('\n'), options.target ?? ts.ScriptTarget.ESNext, true)
    host.getSourceFile = (name, ...args) =>
        name === path ? fixture : original(name, ...args)
    const program = ts.createProgram([path], options, host)
    const diagnostics = program.getSemanticDiagnostics(fixture)
    expect(diagnostics.map(d => d.code)).toEqual([2322, 2322])
    expect(diagnostics.map(d => fixture.getLineAndCharacterOfPosition(d.start ?? 0).line)).toEqual([2, 5])
})
