/**
 * EdgeFilterChip Component
 *
 * Says that connections are filtered out of the city, and clears the filter. It is always
 * on screen, so a filtered city is not taken for the whole truth.
 */

import { useId } from 'react'
import { useCanvasStore } from '../store'
import { useEdgeFilterStore } from '../edgeFilterStore'
import { isDefaultFilter } from '../edgeFilter'
import { useEdgeCounts } from '../hooks/useEdgeCounts'

export function EdgeFilterChip() {
  const isCity = useCanvasStore((s) => s.activeLayout === 'city')
  const isFiltered = useEdgeFilterStore((s) => !isDefaultFilter(s.filter))
  const resetFilter = useEdgeFilterStore((s) => s.resetFilter)
  const counts = useEdgeCounts()
  const countId = useId()

  const kinds = counts ? Object.values(counts) : []
  const passing = kinds.reduce((sum, kind) => sum + kind.passing, 0)
  const total = kinds.reduce((sum, kind) => sum + kind.total, 0)

  // The status region is there before the chip, so that its first number is announced too
  return (
    <div role="status" className="self-center">
      {isCity && isFiltered && counts && (
        <button
          type="button"
          onClick={resetFilter}
          className="px-3 py-1 rounded-full bg-blue-600 text-white text-xs font-medium shadow hover:bg-blue-500"
          aria-label="Clear the connection filter"
          aria-describedby={countId}
        >
          <span id={countId}>
            {passing.toLocaleString()} of {total.toLocaleString()} connections
          </span>{' '}
          · Clear
        </button>
      )}
    </div>
  )
}
