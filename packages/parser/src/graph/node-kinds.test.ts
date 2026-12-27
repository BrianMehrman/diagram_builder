import { describe, expect, it } from 'vitest'
import type { RepositoryContext } from '../repository/repository-loader'
import type { PackageInfo } from '../repository/package-info'
import { convertToIVM } from '../ivm/ivm-converter'
import { buildParseResult } from '../ivm/build-parse-result'
import { SemanticTier } from '../../../core/src/ivm/semantic-tier.js'
import { buildDependencyGraph } from './graph-builder'

const build = (files: Record<string, string>, packages?: PackageInfo) =>
  buildDependencyGraph(
    Object.entries(files).map(([name, content]) => ({ filePath: `/repo/${name}`, content })),
    packages
  )
type Graph = ReturnType<typeof build>
const idsOf = (graph: Graph, type: string) =>
  graph
    .getNodes()
    .filter((n) => n.type === type)
    .map((n) => n.id)
const edgesOf = (graph: Graph, type: string) =>
  graph
    .getEdges()
    .filter((e) => e.type === type)
    .map((e) => `${e.source} -> ${e.target}`)

describe('interfaces, enums and variables', () => {
  const graph = build({
    'a.ts': `export interface Shape { area(): number; name: string }
      export enum Color { Red, Green }
      export const LIMIT = 10
      export const run = () => { const local = 1; return local }
      const Registry = class Registry {}`,
  })

  it('gives one node of each kind, exported by its file', () => {
    expect(idsOf(graph, 'interface')).toEqual(['interface:/repo/a.ts:Shape'])
    expect(idsOf(graph, 'enum')).toEqual(['enum:/repo/a.ts:Color'])
    expect(idsOf(graph, 'variable')).toEqual(['variable:/repo/a.ts:LIMIT'])
    for (const id of ['interface:/repo/a.ts:Shape', 'enum:/repo/a.ts:Color'])
      expect(edgesOf(graph, 'exports')).toContain(`file:/repo/a.ts -> ${id}`)
  })

  it('keeps a constant that holds a function or class as that', () => {
    expect(idsOf(graph, 'function')).toEqual(['function:/repo/a.ts:run'])
    expect(idsOf(graph, 'class')).toEqual(['class:/repo/a.ts:Registry'])
  })

  it('describes them', () => {
    expect(graph.getNode('interface:/repo/a.ts:Shape')?.metadata).toMatchObject({
      methods: ['area'],
      methodCount: 1,
      properties: ['name'],
      isExported: true,
      startLine: 1,
    })
    expect(graph.getNode('enum:/repo/a.ts:Color')?.metadata.members).toEqual(['Red', 'Green'])
    expect(graph.getNode('variable:/repo/a.ts:LIMIT')?.metadata.kind).toBe('const')
  })
})

describe('implements and extends', () => {
  it('finds an imported interface, also a generic one and through an index file', () => {
    const graph = build({
      'types.ts': 'export interface Store<T> { get(): T }',
      'names.ts': 'export interface Named { name: string }',
      'index.ts': "export { Named } from './names'",
      'user.ts': `import { Store as S } from './types'
        import type { Named } from './index'
        export class Users implements S<string>, Named { name = ''; get() { return '' } }`,
    })
    expect(edgesOf(graph, 'implements').sort()).toEqual([
      'class:/repo/user.ts:Users -> interface:/repo/names.ts:Named',
      'class:/repo/user.ts:Users -> interface:/repo/types.ts:Store',
    ])
  })

  it('uses the import when several files declare the name, and guesses nothing without one', () => {
    const files = {
      'a.ts': 'export interface Props { a: 1 }',
      'b.ts': 'export interface Props { b: 1 }',
    }
    const imported = build({
      ...files,
      'c.ts': "import { Props } from './b'\nclass C implements Props { b = 1 as const }",
    })
    expect(edgesOf(imported, 'implements')).toEqual([
      'class:/repo/c.ts:C -> interface:/repo/b.ts:Props',
    ])
    const unclear = build({ ...files, 'c.ts': 'class C implements Props {}' })
    expect(edgesOf(unclear, 'implements')).toEqual([])
  })

  it('does not take a type of a library for one of the repository', () => {
    const graph = build({
      'a.ts': 'export class Component {}',
      'b.ts': "import { Component } from 'react'\nclass B extends Component {}",
    })
    expect(edgesOf(graph, 'extends')).toEqual([])
  })

  it('connects interfaces that extend each other, and never a function or variable', () => {
    const graph = build({
      'a.ts': `interface A {}
        interface B<T> extends A, C<T> {}
        interface C<T> { c: T }
        const Mixin = make()
        class D extends Mixin {}`,
    })
    expect(edgesOf(graph, 'extends').sort()).toEqual([
      'interface:/repo/a.ts:B -> interface:/repo/a.ts:A',
      'interface:/repo/a.ts:B -> interface:/repo/a.ts:C',
    ])
  })
})

describe('external libraries', () => {
  it('gives one node per library, with one edge from each file that imports it', () => {
    const graph = build({
      'a.tsx': "import React from 'react'\nimport { jsx } from 'react/jsx-runtime'",
      'b.tsx': "import type { FC } from 'react'\nimport { readFile } from 'node:fs/promises'",
    })
    expect(idsOf(graph, 'module')).toEqual(['external:react', 'external:fs'])
    expect(edgesOf(graph, 'imports')).toEqual([
      'file:/repo/a.tsx -> external:react',
      'file:/repo/b.tsx -> external:react',
      'file:/repo/b.tsx -> external:fs',
    ])
    expect(graph.getNode('external:fs')?.metadata).toMatchObject({
      isExternal: true,
      isBuiltin: true,
      infrastructureType: 'filesystem',
    })
  })

  it('takes nothing for a library that belongs to the repository or the build tool', () => {
    const graph = build(
      {
        'src/components/Button.tsx': 'export const Button = 1',
        'src/store/index.ts': 'export const store = 1',
        'src/a.ts': `import { Button } from 'components/Button'
          import { store } from 'src/store'
          import { x } from '@/x'
          import { y } from '~/y'
          import { z } from '#z'
          import { w } from '$lib/w'
          import pages from 'virtual:pages'
          import { core } from '@own/core/deep'`,
      },
      { ownNames: new Set(['@own/core']), dependencies: {}, devDependencies: {} }
    )
    expect(idsOf(graph, 'module')).toEqual([])
  })

  it('knows the version', () => {
    const packages = {
      ownNames: new Set<string>(),
      dependencies: { zod: '^4.0.0' },
      devDependencies: {},
    }
    const graph = build({ 'a.ts': "import { z } from 'zod'" }, packages)
    expect(graph.getNode('external:zod')?.metadata.packageVersion).toBe('^4.0.0')
  })
})

describe('the tiers', () => {
  const context: RepositoryContext = {
    path: '/repo',
    files: [],
    metadata: { type: 'local', fileCount: 1, scannedAt: new Date(0) },
  }
  const { tiers } = buildParseResult(
    convertToIVM(
      build({
        'a.ts':
          "import { z } from 'zod'\nexport interface A {}\nexport enum B { X }\nexport const C = 1",
      }),
      context,
      { name: 'repo' }
    )
  )
  const inTier = (tier: SemanticTier) => tiers[tier].nodes.map((n) => n.type).sort()

  it('have all kinds in the tier of the city, with their file as parent', () => {
    expect(inTier(SemanticTier.Symbol)).toEqual(
      ['enum', 'file', 'interface', 'module', 'variable'].sort()
    )
    for (const node of tiers[SemanticTier.Symbol].nodes) {
      if (node.type === 'file' || node.type === 'module') expect(node.parentId).toBeUndefined()
      else expect(node.parentId).toBe('file:/repo/a.ts')
    }
  })

  it('have files and libraries in the File tier', () => {
    expect(inTier(SemanticTier.File)).toEqual(['file', 'module'])
  })
})
