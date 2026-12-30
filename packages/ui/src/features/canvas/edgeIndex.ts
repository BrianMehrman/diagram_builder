/**
 * The edges of each node, by direction
 *
 * Call queries ask "what does this node call" and "who calls it" on every render. The index
 * answers with one lookup instead of a scan of the whole edge array. It is derived from the
 * graph and cached per graph object, so it cannot go stale and needs no place in the store.
 */

import type { EdgeType } from '@diagram-builder/core'
import type { IVMEdge, IVMGraph } from '../../shared/types'

export interface NodeEdges {
  readonly outgoing: readonly IVMEdge[]
  readonly incoming: readonly IVMEdge[]
}
export type EdgeIndex = ReadonlyMap<string, NodeEdges>

interface MutableNodeEdges {
  outgoing: IVMEdge[]
  incoming: IVMEdge[]
}

/** Shared by every unknown node: frozen, so no caller can change what others see */
const EMPTY: NodeEdges = Object.freeze({
  outgoing: Object.freeze<IVMEdge[]>([]),
  incoming: Object.freeze<IVMEdge[]>([]),
})

const cache = new WeakMap<IVMGraph, EdgeIndex>()

/** Id of a node → its outgoing and incoming edges, in the order of the input. One pass. */
export function buildEdgeIndex(edges: readonly IVMEdge[]): EdgeIndex {
  const index = new Map<string, MutableNodeEdges>()
  const entry = (id: string): MutableNodeEdges => {
    const found = index.get(id)
    if (found) return found
    const created: MutableNodeEdges = { outgoing: [], incoming: [] }
    index.set(id, created)
    return created
  }
  for (const edge of edges) {
    entry(edge.source).outgoing.push(edge)
    entry(edge.target).incoming.push(edge)
  }
  return index
}

/** The index of a graph, built once per graph object */
export function getEdgeIndex(graph: IVMGraph): EdgeIndex {
  const cached = cache.get(graph)
  if (cached) return cached
  const index = buildEdgeIndex(graph.edges)
  cache.set(graph, index)
  return index
}

/** The edges of a node, optionally only those of one type. Never undefined; do not mutate. */
export function getNodeEdges(index: EdgeIndex, nodeId: string, type?: EdgeType): NodeEdges {
  const found = index.get(nodeId)
  if (!found) return EMPTY
  if (type === undefined) return found
  return {
    outgoing: found.outgoing.filter((edge) => edge.type === type),
    incoming: found.incoming.filter((edge) => edge.type === type),
  }
}
