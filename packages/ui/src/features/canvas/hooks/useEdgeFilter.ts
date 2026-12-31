import { useCallback } from 'react'
import { passesEdgeFilter } from '../edgeFilter'
import { useEdgeFilterStore } from '../edgeFilterStore'
import type { IVMEdge } from '../../../shared/types'

/** The test for one edge; the same function while the filter stays the same */
export function useEdgeFilter(): (edge: IVMEdge) => boolean {
  const filter = useEdgeFilterStore((s) => s.filter)
  return useCallback((edge: IVMEdge) => passesEdgeFilter(edge, filter), [filter])
}
