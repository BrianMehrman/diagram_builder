/**
 * The methods of each structure
 *
 * The city is laid out from the Symbol tier, which has no methods: the parser puts them in the
 * Detail tier. The interiors take them from the full graph, so the layout and the places of the
 * buildings stay as they are.
 */

import { sortMethodsByVisibility } from '../views/methodUtils'
import type { IVMGraph, IVMNode } from '../../../shared/types'

export type MethodIndex = ReadonlyMap<string, readonly IVMNode[]>

const cache = new WeakMap<IVMGraph, MethodIndex>()

/** Id of a structure → its methods, in the order of the floors. Built once per graph. */
export function methodsByParent(graph: IVMGraph): MethodIndex {
  const cached = cache.get(graph)
  if (cached) return cached
  const byParent = new Map<string, IVMNode[]>()
  for (const node of graph.nodes) {
    if (node.type !== 'method' || !node.parentId) continue
    const siblings = byParent.get(node.parentId)
    if (siblings) siblings.push(node)
    else byParent.set(node.parentId, [node])
  }
  const index = new Map(
    [...byParent].map(([id, methods]) => [id, sortMethodsByVisibility(methods)])
  )
  cache.set(graph, index)
  return index
}
