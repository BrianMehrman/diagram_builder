import { useMemo } from 'react'
import { SemanticTier } from '@diagram-builder/core'
import { useCanvasStore } from '../store'
import { useEdgeFilterStore } from '../edgeFilterStore'
import {
  DEFAULT_FILTER,
  edgeCounts,
  isCounted,
  passesEdgeFilter,
  type EdgeCounts,
} from '../edgeFilter'
import { useFilterContext } from './useEdgeFilter'

/** The tier the city is drawn from */
function useDrawnGraph() {
  return useCanvasStore((s) => s.resolver?.getTier(SemanticTier.Symbol))
}

/** The connections of the codebase, counted for the filter; null while there is no graph */
export function useEdgeCounts(): EdgeCounts | null {
  const graph = useDrawnGraph()
  const context = useFilterContext(graph)
  const filter = useEdgeFilterStore((s) => s.filter)
  return useMemo(
    () => (graph ? edgeCounts(graph, filter, context) : null),
    [graph, filter, context]
  )
}

/** True when the path of the filter, on its own, leaves no connection of the codebase */
export function usePathMatchesNothing(): boolean {
  const graph = useDrawnGraph()
  const context = useFilterContext(graph)
  const path = useEdgeFilterStore((s) => s.filter.path)
  return useMemo(() => {
    if (!graph || !path.trim()) return false
    const onlyPath = { ...DEFAULT_FILTER, path }
    return !graph.edges.some((edge) => isCounted(edge) && passesEdgeFilter(edge, onlyPath, context))
  }, [graph, path, context])
}
