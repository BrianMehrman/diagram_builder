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
import type { DistrictLayout } from '../../layout/types'
import type { IVMEdge, IVMGraph, IVMNode, Position3D } from '../../../../shared/types'

const DRAWN_EDGE_TYPES: ReadonlySet<IVMEdge['type']> = new Set([
  'imports',
  'depends_on',
  'calls',
  'extends',
  'implements',
] as const)

export interface CityFilteringResult {
  /** Nodes that are not external libraries */
  internalNodes: IVMNode[]
  /** External library nodes */
  externalNodes: IVMNode[]
  /** Class ID → its method nodes in floor order, from the full graph (see `methodsByParent`) */
  methodsByClass: MethodIndex
  /** Node ID → node lookup */
  nodeMap: Map<string, IVMNode>
  /**
   * Edges to draw. Those inside one district are left out, because standing close together
   * already shows them; a selected node keeps all of its own.
   */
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

  const visibleEdges = useMemo(() => {
    const districtOf = new Map<string, string>()
    for (const { id, blocks } of districts) {
      for (const { fileId, children } of blocks) {
        districtOf.set(fileId, id)
        for (const { nodeId } of children) districtOf.set(nodeId, id)
      }
    }
    return graph.edges.filter(({ type, source, target }) => {
      if (!DRAWN_EDGE_TYPES.has(type) || source === target) return false
      if (!positions.has(source) || !positions.has(target)) return false
      if (source === focusNodeId || target === focusNodeId) return true
      // External libraries stand in no district
      const district = districtOf.get(source)
      return district === undefined || district !== districtOf.get(target)
    })
  }, [graph.edges, positions, districts, focusNodeId])

  return {
    internalNodes,
    externalNodes,
    methodsByClass,
    nodeMap,
    visibleEdges,
  }
}
