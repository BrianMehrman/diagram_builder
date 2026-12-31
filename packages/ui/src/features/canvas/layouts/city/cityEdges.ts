/** Which edges the city can draw: the rule, without React */

import { DRAWN_EDGE_TYPES } from '../../edgeFilter'
import type { DistrictLayout } from '../../layout/types'
import type { IVMEdge, Position3D } from '../../../../shared/types'

/**
 * Edges inside one district are left out, because standing close together already shows them;
 * a focused node keeps all of its own.
 */
export function cityEdges(
  edges: IVMEdge[],
  positions: ReadonlyMap<string, Position3D>,
  districts: DistrictLayout[],
  focusNodeId: string | null
): IVMEdge[] {
  const districtOf = new Map<string, string>()
  for (const { id, blocks } of districts) {
    for (const { fileId, children } of blocks) {
      districtOf.set(fileId, id)
      for (const { nodeId } of children) districtOf.set(nodeId, id)
    }
  }
  return edges.filter(({ type, source, target }) => {
    if (!DRAWN_EDGE_TYPES.has(type) || source === target) return false
    if (!positions.has(source) || !positions.has(target)) return false
    if (source === focusNodeId || target === focusNodeId) return true
    // External libraries stand in no district
    const district = districtOf.get(source)
    return district === undefined || district !== districtOf.get(target)
  })
}
