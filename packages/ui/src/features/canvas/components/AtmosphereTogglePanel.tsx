/**
 * AtmosphereTogglePanel Component
 *
 * Checkbox group for toggling individual atmospheric indicators on/off.
 * Each checkbox maps to a key in `citySettings.atmosphereOverlays`.
 * The texts are those of the active skin. Only rendered in city view mode. A control is disabled, with the reason shown, when the
 * loaded graph has no data for it.
 */

import { useCanvasStore } from '../store'
import type { AtmosphereOverlayKey } from '../store'
import { useSkin } from '../skins'
import { UNAVAILABLE_REASON, useIndicatorAvailability } from './atmosphere/indicatorAvailability'

const KEYS: AtmosphereOverlayKey[] = ['cranes', 'lighting', 'smog', 'deprecated']

export function AtmosphereTogglePanel() {
  const overlays = useCanvasStore((s) => s.citySettings.atmosphereOverlays)
  const toggle = useCanvasStore((s) => s.toggleAtmosphereOverlay)
  const viewMode = useCanvasStore((s) => s.viewMode)
  const { indicators } = useSkin().texts
  const availability = useIndicatorAvailability()

  // Only show in city view
  if (viewMode !== 'city') return null

  return (
    <div className="space-y-1.5" data-testid="atmosphere-toggle-panel">
      <span className="text-gray-400 text-xs">Atmosphere Indicators</span>
      {KEYS.map((key) => {
        const { label, description } = indicators[key]
        const available = availability[key]
        const reasonId = `atmosphere-reason-${key}`
        return (
          <div key={key}>
            <label
              className={`flex items-center gap-2 px-2 py-1 rounded ${
                available ? 'hover:bg-gray-700 cursor-pointer' : 'opacity-60 cursor-not-allowed'
              }`}
              title={available ? description : UNAVAILABLE_REASON[key]}
            >
              <input
                type="checkbox"
                checked={available && overlays[key]}
                disabled={!available}
                onChange={() => toggle(key)}
                className="w-3.5 h-3.5 rounded border-gray-600 bg-gray-700 text-blue-500 focus:ring-blue-500 focus:ring-offset-0 cursor-pointer disabled:cursor-not-allowed"
                data-testid={`atmosphere-toggle-${key}`}
                aria-label={`Toggle ${label.toLowerCase()} indicator`}
                aria-describedby={available ? undefined : reasonId}
              />
              <span className="text-xs text-gray-200">{label}</span>
            </label>
            {!available && (
              <p id={reasonId} className="px-2 pb-1 text-[11px] leading-snug text-gray-400">
                {UNAVAILABLE_REASON[key]}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
