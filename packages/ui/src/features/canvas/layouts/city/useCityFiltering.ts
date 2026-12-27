/**
 * useCityFiltering Hook
 *
 * Splits graph nodes into internal vs external, and selects the edges to draw.
 *
 * Extracted from CityView to enable sharing across sub-orchestrators.
 */

import { useMemo } from 'react'
import { buildMethodChildMap } from '../../components/buildings/floorBandUtils'
import { useCanvasStore } from '../../store'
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
  /** Parent ID → child nodes for x-ray mode */
  childrenByFile: Map<string, IVMNode[]>
  /** Class ID → method child nodes (always computed for floor bands) */
  methodsByClass: Map<string, IVMNode[]>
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
 * @param graph - The full graph
 * @param positions - Layout positions from useCityLayout
 * @param districts - Districts from useCityLayout
 */
export function useCityFiltering(
  graph: IVMGraph,
  positions: Map<string, Position3D>,
  districts: DistrictLayout[]
): CityFilteringResult {
  const isXRayMode = useCanvasStore((s) => s.isXRayMode)
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId)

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

  // Build a map of class id -> method child nodes (always computed for floor bands)
  const methodsByClass = useMemo(() => buildMethodChildMap(graph.nodes), [graph.nodes])

  // Build a map of file id -> child nodes for x-ray mode
  const childrenByFile = useMemo(() => {
    if (!isXRayMode) return new Map<string, IVMNode[]>()
    const map = new Map<string, IVMNode[]>()
    for (const node of graph.nodes) {
      if (node.type === 'class' || node.type === 'method' || node.type === 'function') {
        const parentId = node.parentId
        if (parentId) {
          const existing = map.get(parentId) ?? []
          existing.push(node)
          map.set(parentId, existing)
        }
      }
    }
    return map
  }, [graph.nodes, isXRayMode])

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
      if (source === selectedNodeId || target === selectedNodeId) return true
      // External libraries stand in no district
      const district = districtOf.get(source)
      return district === undefined || district !== districtOf.get(target)
    })
  }, [graph.edges, positions, districts, selectedNodeId])

  return {
    internalNodes,
    externalNodes,
    childrenByFile,
    methodsByClass,
    nodeMap,
    visibleEdges,
  }
}
