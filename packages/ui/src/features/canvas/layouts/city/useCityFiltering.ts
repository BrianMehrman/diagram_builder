/**
 * useCityFiltering Hook
 *
 * Splits graph nodes into internal vs external, and selects the edges to draw.
 *
 * Extracted from CityView to enable sharing across sub-orchestrators.
 */

import { useMemo } from 'react'
import { useCanvasStore } from '../../store'
import { methodsByParent, type MethodIndex } from '../../interior/methodIndex'
import { useFocusNodeId } from '../../hooks/useFocusNodeId'
import { cityEdges } from './cityEdges'
import type { DistrictLayout } from '../../layout/types'
import type { IVMGraph, IVMNode, Position3D } from '../../../../shared/types'

export interface CityFilteringResult {
  /** Nodes that are not external libraries */
  internalNodes: IVMNode[]
  /** External library nodes */
  externalNodes: IVMNode[]
  /** Class ID → its method nodes in floor order, from the full graph (see `methodsByParent`) */
  methodsByClass: MethodIndex
  /** Node ID → node lookup */
  nodeMap: Map<string, IVMNode>
  /** Edges to draw: see `cityEdges` */
  visibleEdges: IVMGraph['edges']
}

/**
 * Filters and groups graph nodes for city rendering.
 *
 * @param graph - The graph the city is laid out from
 * @param positions - Layout positions from useCityLayout
 * @param districts - Districts from useCityLayout
 */
export function useCityFiltering(
  graph: IVMGraph,
  positions: Map<string, Position3D>,
  districts: DistrictLayout[]
): CityFilteringResult {
  const focusNodeId = useFocusNodeId()

  // Separate internal and external nodes
  const internalNodes = useMemo(
    () => graph.nodes.filter((n) => !(n.metadata.properties?.isExternal as boolean | undefined)),
    [graph.nodes]
  )

  const externalNodes = useMemo(
    () =>
      graph.nodes.filter(
        (n) => (n.metadata.properties?.isExternal as boolean | undefined) === true
      ),
    [graph.nodes]
  )

  // The city is laid out from the Symbol tier, which has no methods: they are in the full graph,
  // as for the interiors. The rest of this hook stays on the layout graph.
  const fullGraph = useCanvasStore((s) => s.parseResult?.graph ?? graph)
  const methodsByClass = useMemo(() => methodsByParent(fullGraph), [fullGraph])

  // Build node lookup for edge rendering
  const nodeMap = useMemo(() => {
    const map = new Map<string, IVMNode>()
    for (const node of graph.nodes) {
      map.set(node.id, node)
    }
    return map
  }, [graph.nodes])

  const visibleEdges = useMemo(
    () => cityEdges(graph.edges, positions, districts, focusNodeId),
    [graph.edges, positions, districts, focusNodeId]
  )

  return {
    internalNodes,
    externalNodes,
    methodsByClass,
    nodeMap,
    visibleEdges,
  }
}
