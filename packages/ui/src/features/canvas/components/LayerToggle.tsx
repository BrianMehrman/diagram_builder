/**
 * LayerToggle Component
 *
 * Two toggle buttons for controlling above-ground and underground layer visibility.
 * Rendered inside the RightPanel alongside the DensitySlider.
 *
 * The underground toggle shows the pipes (the U key does the same) and has a sub-toggle
 * for pipes to external libraries.
 */

import { useCanvasStore } from '../store'
import { useSkin } from '../skins'
import { VisibilityLegend } from './VisibilityLegend'

export function LayerToggle() {
  const visibleLayers = useCanvasStore((s) => s.visibleLayers)
  const toggleLayer = useCanvasStore((s) => s.toggleLayer)
  const undergroundVisible = useCanvasStore((s) => s.citySettings.undergroundVisible)
  const externalPipesVisible = useCanvasStore((s) => s.citySettings.externalPipesVisible)
  const toggleUndergroundVisible = useCanvasStore((s) => s.toggleUndergroundVisible)
  const toggleExternalPipes = useCanvasStore((s) => s.toggleExternalPipes)

  const activeLayout = useCanvasStore((s) => s.activeLayout)
  const { overhead } = useSkin().texts

  return (
    <div className="flex flex-col gap-2">
      {/* Above-ground layer toggle */}
      <button
        onClick={() => toggleLayer('aboveGround')}
        className={`flex-1 px-2 py-1.5 rounded text-xs font-medium transition-colors ${
          visibleLayers.aboveGround ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-400'
        }`}
        aria-label="Toggle above ground layer"
        aria-pressed={visibleLayers.aboveGround}
      >
        Above Ground
      </button>

      {/* Underground toggle */}
      <div className="flex flex-col gap-1">
        <button
          onClick={toggleUndergroundVisible}
          className={`flex-1 px-2 py-1.5 rounded text-xs font-medium transition-colors ${
            undergroundVisible ? 'bg-amber-600 text-white' : 'bg-gray-700 text-gray-400'
          }`}
          aria-label="Toggle underground pipe layer"
          aria-pressed={undergroundVisible}
        >
          Underground
        </button>

        {/* External deps sub-toggle — only active when underground is on */}
        <button
          onClick={toggleExternalPipes}
          disabled={!undergroundVisible}
          className={`px-2 py-1 rounded text-xs transition-colors ml-2 ${
            !undergroundVisible
              ? 'bg-gray-800 text-gray-600 cursor-not-allowed'
              : externalPipesVisible
                ? 'bg-amber-500 text-white'
                : 'bg-gray-700 text-gray-400'
          }`}
          aria-label="Toggle external dependency pipes"
          aria-pressed={externalPipesVisible}
          aria-disabled={!undergroundVisible}
        >
          ↳ External Deps
        </button>
      </div>
      {/* Legend of the overhead edges (Story 11-13) */}
      <div className="mt-2 border-t border-gray-700 pt-2">
        <p className="text-xs text-gray-500 mb-1">{overhead.title}</p>
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-1.5 text-xs text-gray-400">
            <span style={{ color: overhead.calls }} aria-hidden="true">
              —
            </span>
            <span>Calls</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-gray-400">
            <span style={{ color: overhead.composes }} aria-hidden="true">
              - -
            </span>
            <span>Composes</span>
          </div>
        </div>
      </div>
      {/* Visibility colours exist only in the city/garden world */}
      {activeLayout === 'city' && <VisibilityLegend />}
    </div>
  )
}
