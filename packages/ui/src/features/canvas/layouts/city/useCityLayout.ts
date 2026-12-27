/**
 * useCityLayout Hook
 *
 * Runs the RadialCityLayoutEngine on the provided graph and returns
 * layout positions, district arc metadata, and ground plane dimensions.
 *
 * Extracted from CityView to enable sharing across sub-orchestrators.
 */

import { useMemo, useEffect } from 'react'
import { withSpan } from '../../../../lib/telemetry'
import { RadialCityLayoutEngine } from '../../layout/engines/radialCityLayout'
import { flattenHierarchicalLayout } from '../../layout/hierarchicalUtils'
import { useCanvasStore } from '../../store'
import { SemanticTier } from '@diagram-builder/core'
import type { GroupNode, NodeType, EdgeType } from '@diagram-builder/core'
import type { IVMGraph, Position3D } from '../../../../shared/types'
import type { CityPlan } from '../../layout/engines/districtPlacement'
import type { Placement } from '../../layout/placementMemory'
import type { DistrictArcMetadata } from '../../layout/engines/radialCityLayout'
import type { BoundingBox, DistrictLayout, ExternalZoneLayout } from '../../layout/types'

const EMPTY_GRAPH: IVMGraph = {
  nodes: [],
  edges: [],
  metadata: {
    name: '',
    schemaVersion: '1.0.0',
    generatedAt: '',
    rootPath: '',
    languages: [],
    stats: {
      totalNodes: 0,
      totalEdges: 0,
      nodesByType: {} as Record<NodeType, number>,
      edgesByType: {} as Record<EdgeType, number>,
    },
  },
  bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } },
}

export interface CityLayoutResult {
  /** Computed position for each node by ID (flattened from hierarchical result) */
  positions: Map<string, Position3D>
  /** District arc metadata from the radial layout */
  districtArcs: DistrictArcMetadata[]
  /** Bounding box enclosing all positioned nodes */
  bounds: BoundingBox
  /** Ground plane width derived from bounds */
  groundWidth: number
  /** Ground plane depth derived from bounds */
  groundDepth: number
  /** Hierarchical district layouts with blocks and children */
  districts: DistrictLayout[]
  /** External infrastructure zone layouts */
  externalZones: ExternalZoneLayout[]
  /** The city at density 1, to remember for the next import */
  plan: CityPlan | null
}

function computeLayout(graph: IVMGraph, density: number, memory: Placement | null) {
  return withSpan('ui.layout.compute', { node_count: graph.nodes.length }, () => {
    const result = new RadialCityLayoutEngine().layout(graph, { density, memory })
    return { ...result, flatPositions: flattenHierarchicalLayout(result) }
  })
}

type ComputedLayout = ReturnType<typeof computeLayout>
interface CachedLayout {
  density: number
  memory: Placement | null
  layout: ComputedLayout
}
const layoutCache = new WeakMap<IVMGraph, CachedLayout>()

/** Several components use the layout of the same graph; compute it once for all of them */
function getSharedLayout(
  graph: IVMGraph,
  density: number,
  memory: Placement | null
): ComputedLayout {
  const cached = layoutCache.get(graph)
  if (cached?.density === density && cached.memory === memory) return cached.layout
  const layout = computeLayout(graph, density, memory)
  layoutCache.set(graph, { density, memory, layout })
  return layout
}

function isSamePlaces(a: Map<string, Position3D>, b: Map<string, Position3D>): boolean {
  if (a.size !== b.size) return false
  for (const [id, { x, y, z }] of a) {
    const other = b.get(id)
    if (!other || other.x !== x || other.y !== y || other.z !== z) return false
  }
  return true
}

/** Recursively collect all Module-tier groups from the hierarchy root */
function getModuleGroups(root: GroupNode): GroupNode[] {
  if (root.tier === SemanticTier.Module) return [root]
  return root.children.flatMap(getModuleGroups)
}

/**
 * Computes the radial city layout for a graph.
 *
 * Memoized on the graph, the density and the remembered placement. Publishes positions to the
 * canvas store so camera flight can use them.
 *
 * Uses flattenHierarchicalLayout() to produce a flat position map from
 * the two-phase hierarchical result.
 */
export function useCityLayout(): CityLayoutResult & { graph: IVMGraph } {
  const resolver = useCanvasStore((s) => s.resolver)
  const layoutDensity = useCanvasStore((s) => s.layoutDensity)
  const memory = useCanvasStore((s) => s.placement?.memory ?? null)
  const setLayoutPositions = useCanvasStore((s) => s.setLayoutPositions)
  const lodLevel = useCanvasStore((s) => s.lodLevel)
  const focusedGroupId = useCanvasStore((s) => s.focusedGroupId)
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId)

  const graph = useMemo(() => {
    if (!resolver) return EMPTY_GRAPH

    // All LOD levels use the Symbol tier (file + class/function nodes) so that
    // 3D buildings are always visible. FileBlock ground planes render
    // for the file nodes; class/function nodes render as buildings inside them.
    //
    // Visual LOD differentiation comes from rendering detail (signs, labels, edge
    // visibility), not from switching to coarser tier graphs. The File and Module
    // tiers only produce flat FileBlock ground planes with no buildings,
    // making LOD 1/2/3 appear empty.
    if (lodLevel <= 2) return resolver.getTier(SemanticTier.Symbol)
    if (lodLevel === 3) {
      const base = resolver.getTier(SemanticTier.Symbol)
      if (!focusedGroupId) return base
      const expanded = resolver.getView({
        baseTier: SemanticTier.Symbol,
        expand: [focusedGroupId],
      }).graph
      // The focused group changes whenever the camera nears another group. Expanding it adds
      // nothing when the Symbol tier already holds its symbols, and a new graph object would
      // get a new layout, which makes the canvas frame the whole city again: the camera would
      // be pulled away from where the user (or a shared link) put it.
      const sameContent =
        expanded.nodes.length === base.nodes.length && expanded.edges.length === base.edges.length
      return sameContent ? base : expanded
    }
    // lodLevel === 4
    if (!selectedNodeId) return resolver.getTier(SemanticTier.Symbol)
    return resolver.getView({ baseTier: SemanticTier.Symbol, focalNodeId: selectedNodeId }).graph
  }, [resolver, lodLevel, focusedGroupId, selectedNodeId])

  const layout = useMemo(
    () => getSharedLayout(graph, layoutDensity, memory),
    [graph, layoutDensity, memory]
  )

  // Publish flattened layout positions to store so camera flight can use them. New positions make
  // the canvas frame the whole city, so the same ones are not published again: saving the
  // placement must not take the camera away from the user.
  useEffect(() => {
    if (isSamePlaces(layout.flatPositions, useCanvasStore.getState().layoutPositions)) return
    setLayoutPositions(layout.flatPositions)
  }, [layout.flatPositions, setLayoutPositions])

  // Centroid computation: determine closest module group to camera and set focusedGroupId
  const setFocusedGroupId = useCanvasStore((s) => s.setFocusedGroupId)
  const parseResult = useCanvasStore((s) => s.parseResult)

  // Subscribes to the store directly so camera movement does not re-render the city
  useEffect(() => {
    if (!parseResult || !layout.flatPositions.size) return

    const centroids = getModuleGroups(parseResult.hierarchy.root).flatMap((group) => {
      const points = group.nodeIds.flatMap((id) => layout.flatPositions.get(id) ?? [])
      if (!points.length) return []
      const mean = (axis: 'x' | 'y' | 'z') =>
        points.reduce((sum, point) => sum + point[axis], 0) / points.length
      return [{ id: group.id, x: mean('x'), y: mean('y'), z: mean('z') }]
    })

    const focusClosestGroup = () => {
      const { position } = useCanvasStore.getState().camera
      let closestId: string | null = null
      let closestDist = Infinity
      for (const { id, x, y, z } of centroids) {
        const dist = Math.hypot(position.x - x, position.y - y, position.z - z)
        if (dist < closestDist) {
          closestDist = dist
          closestId = id
        }
      }
      setFocusedGroupId(closestId)
    }

    let timer = setTimeout(focusClosestGroup, 300)
    const unsubscribe = useCanvasStore.subscribe((state, previous) => {
      if (state.camera.position === previous.camera.position) return
      clearTimeout(timer)
      timer = setTimeout(focusClosestGroup, 300)
    })

    return () => {
      unsubscribe()
      clearTimeout(timer)
    }
  }, [layout.flatPositions, parseResult, setFocusedGroupId])

  const groundWidth = layout.bounds.max.x - layout.bounds.min.x
  const groundDepth = layout.bounds.max.z - layout.bounds.min.z
  const districtArcs = (layout.metadata?.districtArcs ?? []) as DistrictArcMetadata[]

  return {
    positions: layout.flatPositions,
    districtArcs,
    bounds: layout.bounds,
    groundWidth,
    groundDepth,
    districts: layout.districts,
    externalZones: layout.externalZones,
    plan: (layout.metadata?.plan as CityPlan | undefined) ?? null,
    graph,
  }
}
