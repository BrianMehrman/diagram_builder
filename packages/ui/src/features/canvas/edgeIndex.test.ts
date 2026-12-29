import { describe, expect, it } from 'vitest'
import { SemanticTier } from '@diagram-builder/core'
import { buildEdgeIndex, getEdgeIndex, getNodeEdges } from './edgeIndex'
import { createGraph, EDGES } from './skins/conformanceFixtures'
import type { IVMEdge } from '../../shared/types'

const edge = (source: string, target: string, type: IVMEdge['type'] = 'calls'): IVMEdge => ({
  id: `${source}--${type}-->${target}`,
  source,
  target,
  type,
  lod: SemanticTier.Symbol,
  metadata: {},
})

describe('buildEdgeIndex', () => {
  it('is empty for no edges', () => {
    expect(buildEdgeIndex([]).size).toBe(0)
  })

  it('lists an edge as outgoing for its source and incoming for its target (same object)', () => {
    const e = edge('a', 'b')
    const index = buildEdgeIndex([e])
    const a = getNodeEdges(index, 'a')
    const b = getNodeEdges(index, 'b')
    expect(a.outgoing).toHaveLength(1)
    expect(a.incoming).toHaveLength(0)
    expect(b.incoming).toHaveLength(1)
    expect(b.outgoing).toHaveLength(0)
    expect(a.outgoing[0]).toBe(e)
    expect(b.incoming[0]).toBe(e)
  })

  it('lists an edge from a node to itself once on each side', () => {
    const e = edge('a', 'a')
    const a = getNodeEdges(buildEdgeIndex([e]), 'a')
    expect(a.outgoing).toEqual([e])
    expect(a.incoming).toEqual([e])
  })

  it('keeps 1000+ edges: outgoing total equals incoming total', () => {
    const edges = Array.from({ length: 1200 }, (_, i) => edge(`n${i % 50}`, `n${(i * 7 + 1) % 80}`))
    const index = buildEdgeIndex(edges)
    let out = 0
    let inc = 0
    for (const value of index.values()) {
      out += value.outgoing.length
      inc += value.incoming.length
    }
    expect(out).toBe(1200)
    expect(inc).toBe(1200)
  })

  it('handles ids that are names on Object.prototype', () => {
    const edges = [edge('__proto__', 'constructor'), edge('toString', '__proto__')]
    const index = buildEdgeIndex(edges)
    expect(getNodeEdges(index, '__proto__').outgoing).toEqual([edges[0]])
    expect(getNodeEdges(index, '__proto__').incoming).toEqual([edges[1]])
    expect(getNodeEdges(index, 'constructor').incoming).toEqual([edges[0]])
    expect(getNodeEdges(index, 'hasOwnProperty')).toEqual({ outgoing: [], incoming: [] })
  })
})

describe('getNodeEdges', () => {
  it('gives two empty arrays for an unknown node, with or without a type', () => {
    const index = buildEdgeIndex([edge('a', 'b')])
    expect(getNodeEdges(index, 'zzz')).toEqual({ outgoing: [], incoming: [] })
    expect(getNodeEdges(index, 'zzz', 'calls')).toEqual({ outgoing: [], incoming: [] })
  })

  it('cannot be changed through the shared empty value', () => {
    const index = buildEdgeIndex([])
    const empty = getNodeEdges(index, 'nope')
    expect(Object.isFrozen(empty)).toBe(true)
    expect(Object.isFrozen(empty.outgoing)).toBe(true)
    expect(Object.isFrozen(empty.incoming)).toBe(true)
    expect(() => (empty.outgoing as IVMEdge[]).push(edge('x', 'y'))).toThrow()
    expect(getNodeEdges(index, 'other').outgoing).toHaveLength(0)
    expect(() => {
      // @ts-expect-error the arrays are readonly
      empty.outgoing.push(edge('x', 'y'))
    }).toThrow()
  })

  it('filters both sides by type', () => {
    const call = edge('a', 'b', 'calls')
    const imp = edge('a', 'b', 'imports')
    const back = edge('c', 'a', 'imports')
    const index = buildEdgeIndex([call, imp, back])
    expect(getNodeEdges(index, 'a', 'calls')).toEqual({ outgoing: [call], incoming: [] })
    expect(getNodeEdges(index, 'a', 'imports')).toEqual({ outgoing: [imp], incoming: [back] })
    expect(getNodeEdges(index, 'b', 'imports').incoming).toEqual([imp])
    expect(getNodeEdges(index, 'a', 'extends')).toEqual({ outgoing: [], incoming: [] })
  })

  it('keeps two edges of one pair with different types apart', () => {
    const call = edge('a', 'b', 'calls')
    const imp = edge('a', 'b', 'imports')
    const a = getNodeEdges(buildEdgeIndex([call, imp]), 'a')
    expect(a.outgoing).toEqual([call, imp])
  })

  it('does not let the filter change the index', () => {
    const index = buildEdgeIndex([edge('a', 'b', 'calls'), edge('a', 'c', 'imports')])
    getNodeEdges(index, 'a', 'calls')
    expect(getNodeEdges(index, 'a').outgoing).toHaveLength(2)
  })
})

describe('getEdgeIndex', () => {
  it('builds once per graph object and again for a new one', () => {
    const graph = createGraph([], [])
    const other = { ...graph }
    expect(getEdgeIndex(graph)).toBe(getEdgeIndex(graph))
    expect(getEdgeIndex(other)).not.toBe(getEdgeIndex(graph))
  })

  it('indexes the edges of the graph', () => {
    const graph = { ...createGraph([], []), edges: [EDGES.call] }
    expect(getNodeEdges(getEdgeIndex(graph), 'functionA').outgoing).toEqual([EDGES.call])
  })
})
