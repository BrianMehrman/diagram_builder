import { describe, it, expect } from 'vitest'
import { buildDependencyGraph } from './graph-builder'

type Source = { filePath: string; content: string }

function callEdges(files: Source[]) {
  const graph = buildDependencyGraph(files)
  return graph.getEdges().filter((e) => e.type === 'calls')
}

describe('call edges', () => {
  it('uses the calling function as the source (AC-1)', () => {
    const edges = callEdges([
      {
        filePath: '/src/a.ts',
        content: `function helper() {}\nexport function main() { helper() }`,
      },
    ])
    expect(edges).toHaveLength(1)
    expect(edges[0]).toMatchObject({
      source: 'function:/src/a.ts:main',
      target: 'function:/src/a.ts:helper',
    })
    expect(edges[0]?.metadata['uncertain']).toBe(false)
  })

  it('uses the calling method as the source, and resolves this.method() in its class', () => {
    const edges = callEdges([
      {
        filePath: '/src/a.ts',
        content: `export class A {\n  run() { this.step() }\n  step() {}\n}\nexport class B {\n  step() {}\n}`,
      },
    ])
    expect(edges).toHaveLength(1)
    expect(edges[0]).toMatchObject({
      source: 'method:/src/a.ts:A.run',
      target: 'method:/src/a.ts:A.step',
    })
  })

  it('keeps the file as the source for top-level calls (AC-2)', () => {
    const edges = callEdges([{ filePath: '/src/a.ts', content: `function boot() {}\nboot()` }])
    expect(edges).toHaveLength(1)
    expect(edges[0]?.source).toBe('file:/src/a.ts')
  })

  it('attributes a call inside a callback to the nearest function with a node', () => {
    const edges = callEdges([
      {
        filePath: '/src/a.ts',
        content: `function inner() {}\nexport function outer(list: number[]) {\n  list.forEach(() => { inner() })\n}`,
      },
    ])
    expect(edges).toHaveLength(1)
    expect(edges[0]?.source).toBe('function:/src/a.ts:outer')
  })

  it('resolves an imported name to the imported file before any global match (AC-3)', () => {
    const edges = callEdges([
      { filePath: '/src/one.ts', content: `export function run() {}` },
      { filePath: '/src/two.ts', content: `export function run() {}` },
      {
        filePath: '/src/caller.ts',
        content: `import { run } from './two'\nexport function go() { run() }`,
      },
    ])
    expect(edges).toHaveLength(1)
    expect(edges[0]).toMatchObject({
      source: 'function:/src/caller.ts:go',
      target: 'function:/src/two.ts:run',
    })
    expect(edges[0]?.metadata['uncertain']).toBe(false)
  })

  it('resolves an alias, and an import whose file has another extension', () => {
    const edges = callEdges([
      { filePath: '/src/util.ts', content: `export function real() {}` },
      {
        filePath: '/src/caller.tsx',
        content: `import { real as other } from './util'\nexport function go() { other() }`,
      },
    ])
    expect(edges).toHaveLength(1)
    expect(edges[0]?.target).toBe('function:/src/util.ts:real')
    expect(edges[0]?.metadata['uncertain']).toBe(false)
  })

  it('keeps a name that matches one function in the repository, marked uncertain', () => {
    const edges = callEdges([
      { filePath: '/src/lib.ts', content: `export function only() {}` },
      { filePath: '/src/caller.ts', content: `export function go() { only() }` },
    ])
    expect(edges).toHaveLength(1)
    expect(edges[0]?.target).toBe('function:/src/lib.ts:only')
    expect(edges[0]?.metadata['uncertain']).toBe(true)
  })

  it('drops a name that matches several functions and is not imported', () => {
    const edges = callEdges([
      { filePath: '/src/one.ts', content: `export function dup() {}` },
      { filePath: '/src/two.ts', content: `export function dup() {}` },
      { filePath: '/src/caller.ts', content: `export function go() { dup() }` },
    ])
    expect(edges).toHaveLength(0)
  })

  it('does not link a call on an unknown object to an unrelated function of that name', () => {
    const edges = callEdges([
      { filePath: '/src/lib.ts', content: `export function get() {}` },
      {
        filePath: '/src/caller.ts',
        content: `export function go(cache: Map<string, number>) { cache.get('x') }`,
      },
    ])
    expect(edges).toHaveLength(0)
  })

  it('does not match a name imported from an outside package to a repository function', () => {
    const edges = callEdges([
      { filePath: '/src/lib.ts', content: `export function debounce() {}` },
      {
        filePath: '/src/caller.ts',
        content: `import { debounce } from 'lodash'\nexport function go() { debounce() }`,
      },
    ])
    expect(edges).toHaveLength(0)
  })

  it('resolves Class.method() and namespace.fn() through imports', () => {
    const edges = callEdges([
      {
        filePath: '/src/svc.ts',
        content: `export class Svc { static make() {} }\nexport function plain() {}`,
      },
      {
        filePath: '/src/caller.ts',
        content: `import { Svc } from './svc'\nimport * as ns from './svc'\nexport function go() { Svc.make(); ns.plain() }`,
      },
    ])
    expect(edges.map((e) => e.target).sort()).toEqual([
      'function:/src/svc.ts:plain',
      'method:/src/svc.ts:Svc.make',
    ])
    expect(edges.every((e) => e.metadata['uncertain'] === false)).toBe(true)
  })
})
