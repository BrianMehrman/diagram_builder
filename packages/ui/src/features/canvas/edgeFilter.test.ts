import { describe, expect, it } from 'vitest'
import {
  edgeCounts,
  edgeKind,
  isDefaultFilter,
  passesEdgeFilter,
  type EdgeFilter,
  type EdgeKind,
} from './edgeFilter'
import { useEdgeFilterStore } from './edgeFilterStore'
import type { IVMEdge } from '../../shared/types'

const ALL: EdgeFilter = { kinds: { calls: true, imports: true, inheritance: true } }
const without = (kind: EdgeKind): EdgeFilter => ({ kinds: { ...ALL.kinds, [kind]: false } })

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
    expect(passesEdgeFilter({ type }, ALL)).toBe(true)
    expect(passesEdgeFilter({ type }, without(kind))).toBe(false)
  })
})

describe('an edge of none of the kinds', () => {
  it('passes, also with every kind off', () => {
    const none: EdgeFilter = { kinds: { calls: false, imports: false, inheritance: false } }
    expect(edgeKind('contains')).toBeNull()
    expect(passesEdgeFilter({ type: 'contains' }, none)).toBe(true)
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
    expect(edgeCounts(graph, ALL)).toEqual({
      calls: { total: 2, passing: 2 },
      imports: { total: 1, passing: 1 },
      inheritance: { total: 0, passing: 0 },
    })
  })

  it('counts what the filter lets through', () => {
    expect(edgeCounts(graph, without('calls'))).toMatchObject({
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
