import { useCallback } from 'react'
import { passesEdgeFilter } from '../edgeFilter'
import { useEdgeFilterStore } from '../edgeFilterStore'
import { useCanvasStore } from '../store'
import { resolveFocusNodeId } from './useFocusNodeId'
import type { IVMEdge } from '../../../shared/types'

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

/**
 * The test for one edge; the same function while the filter and the choice stay the same.
 * The chosen connection passes, whatever the filter hides.
 */
export function useEdgeFilter(): (edge: IVMEdge) => boolean {
  const filter = useEdgeFilterStore((s) => s.filter)
  const isChosen = useIsChosenEdge()
  return useCallback(
    (edge: IVMEdge) => isChosen(edge) || passesEdgeFilter(edge, filter),
    [filter, isChosen]
  )
}
