/**
 * Which drawn call edges belong to the selected method or class
 *
 * The city draws edges of the Symbol tier, where calls are aggregated to pairs of classes,
 * functions or files. The calls here are raw: they end at methods. So the match is made on the
 * ends mapped to the Symbol tier (a method becomes its class), with the raw edge id as a second
 * way in for views that keep raw edges.
 */

import { getNodeEdges, type EdgeIndex } from '../edgeIndex'
import type { MethodIndex } from '../interior/methodIndex'
import type { IVMGraph } from '../../../shared/types'

export interface CallHighlight {
  edgeIds: ReadonlySet<string>
  /** "<source>-><target>" of the Symbol-tier nodes */
  pairs: ReadonlySet<string>
}

export function callHighlight(
  graph: IVMGraph,
  index: EdgeIndex,
  methods: MethodIndex,
  selectedId: string | null
): CallHighlight | null {
  if (selectedId === null) return null
  const selected = graph.nodes.find(({ id }) => id === selectedId)
  if (selected?.type !== 'method' && selected?.type !== 'class') return null

  const classOf = new Map<string, string>()
  for (const [parentId, list] of methods) {
    for (const { id } of list) classOf.set(id, parentId)
  }
  const own = new Set([selectedId])
  if (selected.type === 'class') {
    for (const { id } of methods.get(selectedId) ?? []) own.add(id)
  }
  const symbolOf = (id: string) => classOf.get(id) ?? id

  const edgeIds = new Set<string>()
  const pairs = new Set<string>()
  for (const id of own) {
    const { outgoing, incoming } = getNodeEdges(index, id, 'calls')
    for (const edge of [...outgoing, ...incoming]) {
      if (own.has(edge.source) && own.has(edge.target)) continue
      edgeIds.add(edge.id)
      const [from, to] = [symbolOf(edge.source), symbolOf(edge.target)]
      // A call inside one class is no drawn edge
      if (from !== to) pairs.add(`${from}->${to}`)
    }
  }
  return pairs.size === 0 ? null : { edgeIds, pairs }
}
