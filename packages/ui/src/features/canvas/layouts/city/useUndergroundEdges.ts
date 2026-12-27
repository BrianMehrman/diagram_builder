/**
 * The edges to draw below the ground, for every skin: imports, depends_on and inheritance.
 *
 * - `citySettings.undergroundVisible` turns the layer on (default: off). A selected node shows
 *   its own edges also when it is off.
 * - `citySettings.externalPipesVisible` adds the edges to external libraries, which are left
 *   out otherwise to avoid clutter.
 */

import { useMemo } from 'react'
import type { Pipe } from '../../components/UndergroundPipes'
import { useCanvasStore } from '../../store'
import { useFocusNodeId } from '../../hooks/useFocusNodeId'
import { classifyEdgeRouting } from '../../views/wireUtils'
import { useCityLayout } from './useCityLayout'
import { useCityFiltering } from './useCityFiltering'
import type { IVMGraph } from '../../../../shared/types'

export function useUndergroundEdges(graph: IVMGraph): Pipe[] {
  const undergroundVisible = useCanvasStore((s) => s.citySettings.undergroundVisible)
  const externalPipesVisible = useCanvasStore((s) => s.citySettings.externalPipesVisible)
  const edgeTierVisibility = useCanvasStore((s) => s.citySettings.edgeTierVisibility)
  const focusNodeId = useFocusNodeId()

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

  return useMemo(() => {
    // Master gate: nothing when the underground layer is off and nothing is selected
    if (!undergroundVisible && focusNodeId === null) return []

    return visibleEdges.flatMap((edge): Pipe[] => {
      if (classifyEdgeRouting(edge.type) !== 'underground') return []

      if (focusNodeId !== null) {
        // Only the pipes of the selected node, but also those to external libraries
        if (edge.source !== focusNodeId && edge.target !== focusNodeId) return []
      } else if (!externalPipesVisible) {
        if (externalNodeIds.has(edge.source) || externalNodeIds.has(edge.target)) return []
      }

      const type = edge.type.toLowerCase()
      const isInheritance = type === 'extends' || type === 'implements' || type === 'inherits'
      if (isInheritance && !edgeTierVisibility.inheritance) return []

      const sourcePosition = positions.get(edge.source)
      const targetPosition = positions.get(edge.target)
      if (!sourcePosition || !targetPosition) return []
      const { id, source, target } = edge
      return [{ id, source, target, sourcePosition, targetPosition, edgeType: edge.type }]
    })
  }, [
    visibleEdges,
    positions,
    externalNodeIds,
    focusNodeId,
    undergroundVisible,
    externalPipesVisible,
    edgeTierVisibility.inheritance,
  ])
}
