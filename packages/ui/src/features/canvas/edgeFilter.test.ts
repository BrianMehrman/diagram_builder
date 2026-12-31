import { describe, expect, it } from 'vitest'
import {
  DEFAULT_FILTER,
  edgeCounts,
  edgeKind,
  filterContext,
  isDefaultFilter,
  isNarrowFilter,
  isTestPath,
  passesEdgeFilter,
  type EdgeFilter,
  type EdgeKind,
} from './edgeFilter'
import { useEdgeFilterStore } from './edgeFilterStore'
import { createGraph } from './skins/conformanceFixtures'
import type { IVMEdge, IVMNode } from '../../shared/types'

const ALL: EdgeFilter = DEFAULT_FILTER
const without = (kind: EdgeKind): EdgeFilter => ({
  ...ALL,
  kinds: { ...ALL.kinds, [kind]: false },
})
const NO_PATHS = { paths: new Map<string, string>() }
const passes = (type: IVMEdge['type'], filter: EdgeFilter) =>
  passesEdgeFilter({ type, source: 'a', target: 'b' }, filter, NO_PATHS)

describe.each<[IVMEdge['type'], EdgeKind]>([
  ['calls', 'calls'],
  ['imports', 'imports'],
  ['depends_on', 'imports'],
  ['extends', 'inheritance'],
  ['implements', 'inheritance'],
  ['inherits', 'inheritance'],
])('an edge of type %s', (type, kind) => {
  it(`is of the kind ${kind}`, () => {
    expect(edgeKind(type)).toBe(kind)
  })

  it('passes while its kind is on, and not when it is off', () => {
    expect(passes(type, ALL)).toBe(true)
    expect(passes(type, without(kind))).toBe(false)
  })
})

describe('an edge of none of the kinds', () => {
  it('passes, also with every kind off', () => {
    const none: EdgeFilter = {
      ...ALL,
      kinds: { calls: false, imports: false, inheritance: false },
    }
    expect(edgeKind('contains')).toBeNull()
    expect(passes('contains', none)).toBe(true)
  })
})

describe('edgeCounts', () => {
  const edge = (type: IVMEdge['type'], source = 'a', target = 'b') => ({ type, source, target })
  const graph = {
    edges: [
      edge('calls'),
      edge('calls', 'b', 'a'),
      edge('imports'),
      edge('exports'),
      edge('inherits'),
      edge('calls', 'a', 'a'),
    ],
  }

  it('counts, per kind, the edges the city can draw', () => {
    expect(edgeCounts(graph, ALL, NO_PATHS)).toEqual({
      calls: { total: 2, passing: 2 },
      imports: { total: 1, passing: 1 },
      inheritance: { total: 0, passing: 0 },
    })
  })

  it('counts what the filter lets through', () => {
    expect(edgeCounts(graph, without('calls'), NO_PATHS)).toMatchObject({
      calls: { total: 2, passing: 0 },
      imports: { total: 1, passing: 1 },
    })
  })
})

describe('isDefaultFilter', () => {
  it('is true for the filter the store starts with and returns to', () => {
    const store = useEdgeFilterStore.getState
    expect(isDefaultFilter(store().filter)).toBe(true)
    store().toggleKind('imports')
    expect(isDefaultFilter(store().filter)).toBe(false)
    store().toggleKind('imports')
    expect(isDefaultFilter(store().filter)).toBe(true)
    store().resetFilter()
    expect(isDefaultFilter(store().filter)).toBe(true)
  })
})

describe('isTestPath', () => {
  it.each([
    'src/a.test.ts',
    'src/a.spec.tsx',
    'src/__tests__/a.ts',
    'tests/e2e/a.ts',
    'src/test/a.ts',
    'pkg/a_test.go',
    'test_a.py',
    'pkg/a_test.py',
  ])('knows %s as a test file', (path) => {
    expect(isTestPath(path)).toBe(true)
  })

  it.each([
    'src/latest.ts',
    'src/contest/a.ts',
    'src/testing.ts',
    'src/test.ts',
    'src/latest_news.py',
    'src/attest_a.py',
    '@playwright/test',
    'vitest',
  ])('does not take %s for a test file', (path) => {
    expect(isTestPath(path)).toBe(false)
  })
})

describe('filtering by path and test files', () => {
  // The root itself has the texts of the filters in it
  const ROOT = '/home/api/tests/repo'
  const node = (id: string, path: string): IVMNode => ({
    id,
    type: 'file',
    lod: 3,
    position: { x: 0, y: 0, z: 0 },
    metadata: { label: id, path, properties: {} },
  })
  const graph = createGraph(
    [
      node('api', `${ROOT}/packages/api/src/server.ts`),
      node('ui', `${ROOT}/packages/ui/src/App.tsx`),
      node('uiTest', `${ROOT}/packages/ui/src/App.test.tsx`),
      node('react', 'react'),
    ],
    []
  )
  graph.metadata.rootPath = ROOT
  const context = filterContext(graph)

  const passesBetween = (source: string, target: string, filter: Partial<EdgeFilter>) =>
    passesEdgeFilter({ type: 'imports', source, target }, { ...ALL, ...filter }, context)

  it.each([
    ['api', 'ui', true],
    ['ui', 'api', true],
    ['ui', 'uiTest', false],
  ])('keeps %s -> %s with packages/api: %s', (source, target, expected) => {
    expect(passesBetween(source, target, { path: 'packages/api' })).toBe(expected)
  })

  it('ignores case, and spaces at both ends of the text', () => {
    expect(passesBetween('api', 'ui', { path: '  Packages/API ' })).toBe(true)
    expect(passesBetween('ui', 'uiTest', { path: 'app.TSX' })).toBe(true)
  })

  it('finds an external library by its name', () => {
    expect(passesBetween('ui', 'react', { path: 'react' })).toBe(true)
  })

  it('never matches the folders above the root', () => {
    expect(passesBetween('api', 'ui', { path: 'home' })).toBe(false)
    expect(passesBetween('api', 'ui', { path: 'tests/repo' })).toBe(false)
  })

  it('hides an edge with a test file at either end', () => {
    expect(passesBetween('ui', 'uiTest', { hideTests: true })).toBe(false)
    expect(passesBetween('uiTest', 'ui', { hideTests: true })).toBe(false)
    expect(passesBetween('api', 'ui', { hideTests: true })).toBe(true)
  })

  it('wants every part of the filter to pass', () => {
    const filter = { path: 'packages/ui', hideTests: true, kinds: without('imports').kinds }
    expect(passesBetween('api', 'ui', filter)).toBe(false)
    expect(passesBetween('api', 'ui', { ...filter, kinds: ALL.kinds })).toBe(true)
  })

  it('counts with the same rule', () => {
    const edges = [
      { type: 'imports' as const, source: 'ui', target: 'api' },
      { type: 'imports' as const, source: 'ui', target: 'react' },
      { type: 'calls' as const, source: 'uiTest', target: 'api' },
    ]
    expect(edgeCounts({ edges }, { ...ALL, path: 'api', hideTests: true }, context)).toMatchObject({
      imports: { total: 2, passing: 1 },
      calls: { total: 1, passing: 0 },
    })
  })
})

describe('a narrow filter', () => {
  const passingCalls = (passing: number) => ({
    calls: { total: 500, passing },
    imports: { total: 500, passing: 500 },
    inheritance: { total: 0, passing: 0 },
  })

  it.each([
    ['src', 0, true],
    ['src', 100, true],
    ['src', 101, false],
    ['', 0, false],
    ['', 100, false],
    ['   ', 100, false],
  ])('with the path "%s" and %i calls left is %s', (path, passing, narrow) => {
    expect(isNarrowFilter({ ...ALL, path }, passingCalls(passing))).toBe(narrow)
  })
})

describe('the direction of the focused node', () => {
  const out = { type: 'calls' as const, source: 'me', target: 'a' }
  const into = { type: 'calls' as const, source: 'b', target: 'me' }
  const others = { type: 'calls' as const, source: 'a', target: 'b' }
  const focused = { ...NO_PATHS, focusNodeId: 'me' }

  it.each([
    ['both', true, true],
    ['out', true, false],
    ['in', false, true],
  ] as const)('%s keeps out: %s, in: %s, and every edge of others', (direction, o, i) => {
    const filter = { ...ALL, direction }
    expect(passesEdgeFilter(out, filter, focused)).toBe(o)
    expect(passesEdgeFilter(into, filter, focused)).toBe(i)
    expect(passesEdgeFilter(others, filter, focused)).toBe(true)
  })

  it.each(['out', 'in'] as const)('%s changes nothing without a focus', (direction) => {
    for (const context of [NO_PATHS, { ...NO_PATHS, focusNodeId: null }]) {
      for (const edge of [out, into, others]) {
        expect(passesEdgeFilter(edge, { ...ALL, direction }, context)).toBe(true)
      }
    }
  })
})

describe('hiding uncertain calls', () => {
  const context = { ...NO_PATHS, certainCalls: new Set(['a->b']) }
  const hiding: EdgeFilter = { ...ALL, hideUncertain: true }
  const passesFrom = (type: IVMEdge['type'], source: string, filter = hiding) =>
    passesEdgeFilter({ type, source, target: 'b' }, filter, context)

  it('hides a call whose pair has no certain call', () => {
    expect(passesFrom('calls', 'c')).toBe(false)
    expect(passesFrom('calls', 'a')).toBe(true)
    expect(passesFrom('calls', 'c', ALL)).toBe(true)
  })

  it.each(['imports', 'depends_on', 'extends', 'implements'] as const)('keeps %s', (type) => {
    expect(passesFrom(type, 'c')).toBe(true)
  })

  it('hides nothing while the calls of the codebase are not known', () => {
    expect(passesEdgeFilter({ type: 'calls', source: 'c', target: 'b' }, hiding, NO_PATHS)).toBe(
      true
    )
  })
})
