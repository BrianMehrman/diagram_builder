/**
 * Who a node calls and who calls it
 *
 * A call starts at a method, a function or a file, never at a class. For a class the answer is
 * therefore read from the class and from its methods ("own"); calls between them are the class
 * talking to itself and are left out.
 */

import { getNodeEdges } from '../edgeIndex'
import type { EdgeIndex } from '../edgeIndex'
import type { IVMEdge, IVMNode } from '../../../shared/types'

export interface CallEntry {
  edge: IVMEdge
  /** The node at the far end of the edge */
  otherId: string
  /** The node of the selection (the class or one of its methods) at the near end */
  ownId: string
}

export interface CallRelations {
  calls: CallEntry[]
  calledBy: CallEntry[]
}

export function callRelations(
  index: EdgeIndex,
  node: IVMNode,
  methodsOfClass: readonly IVMNode[]
): CallRelations {
  const ownIds = [node.id, ...(node.type === 'class' ? methodsOfClass.map((m) => m.id) : [])]
  const own = new Set(ownIds)
  const calls: CallEntry[] = []
  const calledBy: CallEntry[] = []
  for (const ownId of ownIds) {
    const { outgoing, incoming } = getNodeEdges(index, ownId, 'calls')
    for (const edge of outgoing) {
      if (!own.has(edge.target)) calls.push({ edge, otherId: edge.target, ownId })
    }
    for (const edge of incoming) {
      if (!own.has(edge.source)) calledBy.push({ edge, otherId: edge.source, ownId })
    }
  }
  return { calls, calledBy }
}
