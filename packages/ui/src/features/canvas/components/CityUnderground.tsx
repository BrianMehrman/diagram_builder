/**
 * CityUnderground Sub-Orchestrator (Stories 11-9, 11-10)
 *
 * Renders structural edges as underground pipe geometry.
 * Covers: imports, depends_on, inherits (extends/implements).
 *
 * Visibility is driven by:
 *   - `citySettings.undergroundVisible` — master toggle (default: off)
 *   - `citySettings.externalPipesVisible` — show external dependency pipes
 *     only when the underground layer is also on (default: off)
 *
 * External pipes (to/from isExternal nodes) are hidden by default to avoid
 * visual clutter from third-party library dependencies.
 */

import { useMemo } from 'react'
import { UndergroundPipes, type Pipe } from './UndergroundPipes'
import { useCityLayout } from '../layouts/city/useCityLayout'
import { useCityFiltering } from '../layouts/city/useCityFiltering'
import { classifyEdgeRouting } from '../views/wireUtils'
import { useCanvasStore } from '../store'
import type { IVMGraph } from '../../../shared/types'

interface CityUndergroundProps {
  graph: IVMGraph
}

export function CityUnderground({ graph }: CityUndergroundProps) {
  const undergroundVisible = useCanvasStore((s) => s.citySettings.undergroundVisible)
  const externalPipesVisible = useCanvasStore((s) => s.citySettings.externalPipesVisible)
  const edgeTierVisibility = useCanvasStore((s) => s.citySettings.edgeTierVisibility)
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId)

  const { positions, districts } = useCityLayout()
  const { visibleEdges } = useCityFiltering(graph, positions, districts)

  // Build a set of external node IDs for O(1) lookup
  const externalNodeIds = useMemo(() => {
    const ids = new Set<string>()
    for (const node of graph.nodes) {
      if (node.metadata.properties?.isExternal as boolean | undefined) ids.add(node.id)
    }
    return ids
  }, [graph.nodes])

  const pipes = useMemo(() => {
    // Master gate: nothing when the underground layer is off and nothing is selected
    if (!undergroundVisible && selectedNodeId === null) return []

    return visibleEdges.flatMap((edge): Pipe[] => {
      if (classifyEdgeRouting(edge.type) !== 'underground') return []

      if (selectedNodeId !== null) {
        // Only the pipes of the selected node, but also those to external libraries
        if (edge.source !== selectedNodeId && edge.target !== selectedNodeId) return []
      } else if (!externalPipesVisible) {
        if (externalNodeIds.has(edge.source) || externalNodeIds.has(edge.target)) return []
      }

      const type = edge.type.toLowerCase()
      const isInheritance = type === 'extends' || type === 'implements' || type === 'inherits'
      if (isInheritance && !edgeTierVisibility.inheritance) return []

      const sourcePosition = positions.get(edge.source)
      const targetPosition = positions.get(edge.target)
      if (!sourcePosition || !targetPosition) return []
      return [{ id: edge.id, sourcePosition, targetPosition, edgeType: edge.type }]
    })
  }, [
    visibleEdges,
    positions,
    externalNodeIds,
    selectedNodeId,
    undergroundVisible,
    externalPipesVisible,
    edgeTierVisibility.inheritance,
  ])

  return pipes.length > 0 ? <UndergroundPipes pipes={pipes} /> : null
}
