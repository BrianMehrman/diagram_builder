import { useMemo } from 'react'
import { SemanticTier } from '@diagram-builder/core'
import { useCanvasStore } from '../store'
import { useEdgeFilterStore } from '../edgeFilterStore'
import { edgeCounts, type EdgeCounts } from '../edgeFilter'

/** The connections of the codebase, counted for the filter; null while there is no graph */
export function useEdgeCounts(): EdgeCounts | null {
  // The tier the city is drawn from
  const graph = useCanvasStore((s) => s.resolver?.getTier(SemanticTier.Symbol))
  const filter = useEdgeFilterStore((s) => s.filter)
  return useMemo(() => (graph ? edgeCounts(graph, filter) : null), [graph, filter])
}
