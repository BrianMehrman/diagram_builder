/**
 * DirectionButtons Component
 *
 * Of the selected node, show all connections, only what it uses, or only what uses it.
 */

import { useEdgeFilterStore } from '../edgeFilterStore'
import { DIRECTION_LABELS, type EdgeDirection } from '../edgeFilter'

const DIRECTIONS: EdgeDirection[] = ['both', 'out', 'in']

export function DirectionButtons() {
  const direction = useEdgeFilterStore((s) => s.filter.direction)
  const setDirection = useEdgeFilterStore((s) => s.setDirection)

  return (
    <div role="group" aria-label="Selected node" className="px-2 py-1 space-y-1">
      <span className="text-gray-400 text-xs">Selected node</span>
      <div className="flex gap-1">
        {DIRECTIONS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setDirection(key)}
            aria-pressed={direction === key}
            className={`flex-1 px-2 py-1 rounded text-xs transition-colors ${
              direction === key
                ? 'bg-blue-600 text-white'
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            {DIRECTION_LABELS[key]}
          </button>
        ))}
      </div>
    </div>
  )
}
