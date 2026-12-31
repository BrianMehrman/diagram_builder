import { describe, expect, it } from 'vitest'
import {
  DEFAULT_FILTER,
  edgeCounts,
  filterContext,
  isTestPath,
  passesEdgeFilter,
  type EdgeFilter,
  type EdgeKind,
} from './edgeFilter'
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
])('an edge of type %s', (type, kind) => {
  it('passes while its kind is on, and not when it is off', () => {
    expect(passes(type, ALL)).toBe(true)
    expect(passes(type, without(kind))).toBe(false)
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
})

describe('isTestPath', () => {
  it.each(['src/a.test.ts', 'src/__tests__/a.ts', 'pkg/a_test.go', 'test_a.py'])(
    'knows %s as a test file',
    (path) => {
      expect(isTestPath(path)).toBe(true)
    }
  )

  it.each(['src/latest.ts', 'src/contest/a.ts', '@playwright/test'])(
    'does not take %s for a test file',
    (path) => {
      expect(isTestPath(path)).toBe(false)
    }
  )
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

  it('never matches the folders above the root', () => {
    expect(passesBetween('api', 'ui', { path: 'home' })).toBe(false)
    expect(passesBetween('api', 'ui', { path: 'tests/repo' })).toBe(false)
  })

  it('hides an edge with a test file at either end', () => {
    expect(passesBetween('ui', 'uiTest', { hideTests: true })).toBe(false)
    expect(passesBetween('uiTest', 'ui', { hideTests: true })).toBe(false)
    expect(passesBetween('api', 'ui', { hideTests: true })).toBe(true)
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
})

describe('hiding uncertain calls', () => {
  const context = { ...NO_PATHS, certainCalls: new Set(['a->b']) }
  const hiding: EdgeFilter = { ...ALL, hideUncertain: true }
  const passesFrom = (type: IVMEdge['type'], source: string) =>
    passesEdgeFilter({ type, source, target: 'b' }, hiding, context)

  it('hides a call whose pair has no certain call', () => {
    expect(passesFrom('calls', 'c')).toBe(false)
    expect(passesFrom('calls', 'a')).toBe(true)
    expect(passesFrom('imports', 'c')).toBe(true)
  })

  it('hides nothing while the calls of the codebase are not known', () => {
    expect(passesEdgeFilter({ type: 'calls', source: 'c', target: 'b' }, hiding, NO_PATHS)).toBe(
      true
    )
  })
})
