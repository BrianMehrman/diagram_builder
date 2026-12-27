/**
 * useCityFiltering Hook
 *
 * Splits graph nodes into internal vs external, groups districts,
 * and filters visible edges.
 *
 * Extracted from CityView to enable sharing across sub-orchestrators.
 */

import { useMemo } from 'react'
import { SemanticTier } from '@diagram-builder/core'
import type { GroupNode } from '@diagram-builder/core'
import { buildMethodChildMap } from '../../components/buildings/floorBandUtils'
import { useCanvasStore } from '../../store'
import type { IVMGraph, IVMNode, Position3D } from '../../../../shared/types'

/** Recursively collect all Module-tier groups from the hierarchy root */
function getModuleGroups(root: GroupNode): GroupNode[] {
  if (root.tier === SemanticTier.Module) return [root]
  return root.children.flatMap(getModuleGroups)
}

export interface CityFilteringResult {
  /** Nodes that are not external libraries */
  internalNodes: IVMNode[]
  /** External library nodes */
  externalNodes: IVMNode[]
  /** Directory path → list of node IDs */
  districtGroups: Map<string, string[]>
  /** Parent ID → child nodes for x-ray mode */
  childrenByFile: Map<string, IVMNode[]>
  /** Class ID → method child nodes (always computed for floor bands) */
  methodsByClass: Map<string, IVMNode[]>
  /** Node ID → node lookup */
  nodeMap: Map<string, IVMNode>
  /** Edges with both endpoints positioned and matching allowed types */
  visibleEdges: IVMGraph['edges']
}

/**
 * Filters and groups graph nodes for city rendering.
 *
 * @param graph - The full graph
 * @param positions - Layout positions from useCityLayout
 */
export function useCityFiltering(
  graph: IVMGraph,
  positions: Map<string, Position3D>
): CityFilteringResult {
  const isXRayMode = useCanvasStore((s) => s.isXRayMode)
  const parseResult = useCanvasStore((s) => s.parseResult)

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

  // Group nodes by GroupHierarchy Module-tier groups — used for cross-district edge
  // detection and district-level data (CityAtmosphere).
  const districtGroups = useMemo(() => {
    if (!parseResult) return new Map<string, string[]>()
    return new Map(getModuleGroups(parseResult.hierarchy.root).map((g) => [g.id, g.nodeIds]))
  }, [parseResult])

  // Reverse lookup: nodeId → district path (for cross-district edge detection)
  const nodeDistrict = useMemo(() => {
    const map = new Map<string, string>()
    for (const [dir, nodeIds] of districtGroups) {
      for (const id of nodeIds) {
        map.set(id, dir)
      }
    }
    // Groups list files. A function, method or class sits in the district of its file, which
    // matters now that call edges start at functions and methods instead of at files.
    const districtByPath = new Map<string, string>()
    for (const node of graph.nodes) {
      const district = map.get(node.id)
      if (node.type === 'file' && district && node.metadata.path) {
        districtByPath.set(node.metadata.path, district)
      }
    }
    for (const node of graph.nodes) {
      if (map.has(node.id) || !node.metadata.path) continue
      const district = districtByPath.get(node.metadata.path)
      if (district) map.set(node.id, district)
    }
    return map
  }, [districtGroups, graph.nodes])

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

  // Filter edges to only those with both endpoints having layout positions.
  // Edges inside one district are left out: being close together already shows them.
  const visibleEdges = useMemo(() => {
    return graph.edges.filter((e) => {
      // Always exclude non-renderable edge types
      if (
        e.type !== 'imports' &&
        e.type !== 'depends_on' &&
        e.type !== 'calls' &&
        e.type !== 'extends'
      ) {
        return false
      }

      // Both endpoints must have positions
      if (!positions.has(e.source) || !positions.has(e.target)) {
        return false
      }

      const srcDistrict = nodeDistrict.get(e.source)
      return srcDistrict === undefined || srcDistrict !== nodeDistrict.get(e.target)
    })
  }, [graph.edges, positions, nodeDistrict])

  return {
    internalNodes,
    externalNodes,
    districtGroups,
    childrenByFile,
    methodsByClass,
    nodeMap,
    visibleEdges,
  }
}
