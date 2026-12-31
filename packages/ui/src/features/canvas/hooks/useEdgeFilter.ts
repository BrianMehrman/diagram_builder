import { useCallback, useMemo } from 'react'
import { certainCallPairs } from '../certainCalls'
import { filterContext, passesEdgeFilter, type FilterContext } from '../edgeFilter'
import { useEdgeFilterStore } from '../edgeFilterStore'
import { useCanvasStore } from '../store'
import { resolveFocusNodeId } from './useFocusNodeId'
import type { IVMEdge, IVMGraph } from '../../../shared/types'

/**
 * Whether a drawn edge is the line of the chosen connection. The city draws a method as its
 * class, so the ends of the connection are mapped the same way; the same function while the
 * choice stays.
 */
export function useIsChosenEdge(): (edge: IVMEdge) => boolean {
  const chosen = useEdgeFilterStore((s) => s.chosen)
  const fullGraph = useCanvasStore((s) => s.parseResult?.graph)
  return useCallback(
    (edge: IVMEdge) =>
      chosen !== null &&
      (edge.id === chosen.edgeId ||
        (edge.source === resolveFocusNodeId(chosen.source, fullGraph) &&
          edge.target === resolveFocusNodeId(chosen.target, fullGraph))),
    [chosen, fullGraph]
  )
}

/** What the rule needs beside the filter, for the drawn edges and the counts alike */
export function useFilterContext(graph: IVMGraph | undefined): FilterContext {
  // The drawn graph does not say which calls are uncertain, the full graph does
  const fullGraph = useCanvasStore((s) => s.parseResult?.graph)
  return useMemo(
    () => ({ ...filterContext(graph), certainCalls: fullGraph && certainCallPairs(fullGraph) }),
    [graph, fullGraph]
  )
}

/**
 * The test for one edge of the graph; the same function while the graph, the filter and the
 * choice stay the same, and the focus too while the filter has a direction. The chosen
 * connection passes, whatever the filter hides.
 */
export function useEdgeFilter(graph: IVMGraph): (edge: IVMEdge) => boolean {
  const filter = useEdgeFilterStore((s) => s.filter)
  const context = useFilterContext(graph)
  const isChosen = useIsChosenEdge()
  // Not read while it means nothing, so that a selection does not make a new test
  const focusNodeId = useCanvasStore((s) =>
    filter.direction === 'both' ? null : resolveFocusNodeId(s.selectedNodeId, s.parseResult?.graph)
  )
  return useCallback(
    (edge: IVMEdge) =>
      isChosen(edge) || passesEdgeFilter(edge, filter, { ...context, focusNodeId }),
    [filter, context, focusNodeId, isChosen]
  )
}
