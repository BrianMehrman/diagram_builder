/**
 * EdgeTierControls Component
 *
 * One switch each for calls, imports and inheritance, the direction of the selected node, a
 * path field, switches for test files and uncertain calls, and a prominent transit map mode
 * button.
 * Only rendered in city view mode.
 */

import { useCanvasStore } from '../store'
import { useEdgeFilterStore } from '../edgeFilterStore'
import { isDefaultFilter, isNarrowFilter, type EdgeKind } from '../edgeFilter'
import { useEdgeCounts, useFarCallCount } from '../hooks/useEdgeCounts'
import { useSkin } from '../skins'
import { PathFilterField } from './PathFilterField'
import { DirectionButtons } from './DirectionButtons'

interface EdgeKindOption {
  key: EdgeKind
  label: string
  description: string
}

const EDGE_KIND_OPTIONS: EdgeKindOption[] = [
  { key: 'calls', label: 'Calls', description: 'Show calls of functions and methods' },
  { key: 'imports', label: 'Imports', description: 'Show imports and dependencies' },
  {
    key: 'inheritance',
    label: 'Inheritance',
    description: 'Show inheritance and implementation edges',
  },
]

export function EdgeTierControls() {
  const shownKinds = useEdgeFilterStore((s) => s.filter.kinds)
  const toggleKind = useEdgeFilterStore((s) => s.toggleKind)
  const hideTests = useEdgeFilterStore((s) => s.filter.hideTests)
  const toggleHideTests = useEdgeFilterStore((s) => s.toggleHideTests)
  const hideUncertain = useEdgeFilterStore((s) => s.filter.hideUncertain)
  const toggleHideUncertain = useEdgeFilterStore((s) => s.toggleHideUncertain)
  const isFiltered = useEdgeFilterStore((s) => !isDefaultFilter(s.filter))
  const resetFilter = useEdgeFilterStore((s) => s.resetFilter)
  const counts = useEdgeCounts()
  const farCalls = useFarCallCount()
  const hasTooManyCallsForFar = useEdgeFilterStore(
    ({ filter }) => farCalls !== null && !isNarrowFilter(filter, farCalls)
  )
  const { structures } = useSkin().texts
  const transitMapMode = useCanvasStore((s) => s.citySettings.transitMapMode)
  const toggleTransit = useCanvasStore((s) => s.toggleTransitMapMode)

  return (
    <div className="space-y-2" data-testid="edge-tier-controls">
      {/* Edge kind checkboxes */}
      <div className="space-y-1.5">
        <span className="text-gray-400 text-xs">Edge Visibility</span>
        {EDGE_KIND_OPTIONS.map((opt) => (
          <label
            key={opt.key}
            className="flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-700 cursor-pointer"
            title={opt.description}
          >
            <input
              type="checkbox"
              checked={shownKinds[opt.key]}
              onChange={() => toggleKind(opt.key)}
              className="w-3.5 h-3.5 rounded border-gray-600 bg-gray-700 text-blue-500 focus:ring-blue-500 focus:ring-offset-0 cursor-pointer"
              data-testid={`edge-kind-toggle-${opt.key}`}
            />
            <span className="text-xs text-gray-200">
              {counts ? `${opt.label} (${counts[opt.key].total.toLocaleString()})` : opt.label}
            </span>
          </label>
        ))}
        <p className="px-2 text-xs text-gray-400">Imports and inheritance run underground.</p>
        <DirectionButtons />
        <div>
          <PathFilterField />
          <div role="status">
            {hasTooManyCallsForFar && (
              <p className="px-2 text-xs text-gray-400">
                Too many calls to draw from far away. Make the path longer, or select something.
              </p>
            )}
          </div>
        </div>
        <label className="flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-700 cursor-pointer">
          <input
            type="checkbox"
            checked={hideTests}
            onChange={toggleHideTests}
            className="w-3.5 h-3.5 rounded border-gray-600 bg-gray-700 text-blue-500 focus:ring-blue-500 focus:ring-offset-0 cursor-pointer"
          />
          <span className="text-xs text-gray-200">Hide test files</span>
        </label>
        <label
          className="flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-700 cursor-pointer"
          title="Calls that were matched by name only"
        >
          <input
            type="checkbox"
            checked={hideUncertain}
            onChange={toggleHideUncertain}
            className="w-3.5 h-3.5 rounded border-gray-600 bg-gray-700 text-blue-500 focus:ring-blue-500 focus:ring-offset-0 cursor-pointer"
          />
          <span className="text-xs text-gray-200">Hide uncertain calls</span>
        </label>
        {isFiltered && (
          <button
            type="button"
            onClick={resetFilter}
            className="px-2 text-xs text-blue-400 hover:text-blue-300 underline"
          >
            Clear filter
          </button>
        )}
      </div>

      {/* Transit map mode button */}
      <button
        onClick={toggleTransit}
        className={`w-full px-3 py-2 rounded text-xs font-medium transition-colors ${
          transitMapMode
            ? 'bg-blue-600 text-white ring-1 ring-blue-400'
            : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
        }`}
        data-testid="transit-map-toggle"
        aria-label="Toggle transit map mode"
        aria-pressed={transitMapMode}
        title={`Transit map mode: dims ${structures} and emphasizes connection lines`}
      >
        {transitMapMode ? 'Transit Map ON' : 'Transit Map'}
      </button>
    </div>
  )
}
