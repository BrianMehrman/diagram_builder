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
  type EdgeFilter,
  type FilterContext,
} from '../edgeFilter'
import { useFilterContext } from './useEdgeFilter'
import type { IVMGraph } from '../../../shared/types'

/** The tier the city is drawn from */
function useDrawnGraph() {
  return useCanvasStore((s) => s.resolver?.getTier(SemanticTier.Symbol))
}

const lastCounts = new WeakMap<
  IVMGraph,
  { filter: EdgeFilter; context: FilterContext; counts: EdgeCounts }
>()

/** The scene and the panels ask for the same numbers: they are counted once */
function countsOf(graph: IVMGraph, filter: EdgeFilter, context: FilterContext): EdgeCounts {
  const last = lastCounts.get(graph)
  // Each caller has a context object of its own, with the same content
  const isSame =
    last?.filter === filter &&
    last.context.paths === context.paths &&
    last.context.certainCalls === context.certainCalls
  if (isSame) return last.counts
  const counts = edgeCounts(graph, filter, context)
  lastCounts.set(graph, { filter, context, counts })
  return counts
}

/** The connections of the codebase, counted for the filter; null while there is no graph */
export function useEdgeCounts(): EdgeCounts | null {
  const graph = useDrawnGraph()
  const context = useFilterContext(graph)
  const filter = useEdgeFilterStore((s) => s.filter)
  return useMemo(() => (graph ? countsOf(graph, filter, context) : null), [graph, filter, context])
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
