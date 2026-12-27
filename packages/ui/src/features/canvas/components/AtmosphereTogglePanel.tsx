/**
 * AtmosphereTogglePanel Component
 *
 * Checkbox group for toggling individual atmospheric indicators on/off.
 * Each checkbox maps to a key in `citySettings.atmosphereOverlays`.
 * Only rendered in city view mode. A control is disabled, with the reason shown, when the
 * loaded graph has no data for it.
 */

import { useCanvasStore } from '../store'
import type { AtmosphereOverlayKey } from '../store'
import { UNAVAILABLE_REASON, useIndicatorAvailability } from './atmosphere/indicatorAvailability'

interface OverlayOption {
  key: AtmosphereOverlayKey
  label: string
  description: string
}

const OVERLAY_OPTIONS: OverlayOption[] = [
  { key: 'cranes', label: 'Cranes', description: 'Construction cranes on high-churn buildings' },
  { key: 'lighting', label: 'Lighting', description: 'Test coverage lighting (bright = tested)' },
  { key: 'smog', label: 'Smog', description: 'Complexity smog over high-complexity districts' },
  { key: 'deprecated', label: 'Deprecated', description: 'Striped overlay on deprecated code' },
]

export function AtmosphereTogglePanel() {
  const overlays = useCanvasStore((s) => s.citySettings.atmosphereOverlays)
  const toggle = useCanvasStore((s) => s.toggleAtmosphereOverlay)
  const viewMode = useCanvasStore((s) => s.viewMode)
  const availability = useIndicatorAvailability()

  // Only show in city view
  if (viewMode !== 'city') return null

  return (
    <div className="space-y-1.5" data-testid="atmosphere-toggle-panel">
      <span className="text-gray-400 text-xs">Atmosphere Indicators</span>
      {OVERLAY_OPTIONS.map((opt) => {
        const available = availability[opt.key]
        const reasonId = `atmosphere-reason-${opt.key}`
        return (
          <div key={opt.key}>
            <label
              className={`flex items-center gap-2 px-2 py-1 rounded ${
                available ? 'hover:bg-gray-700 cursor-pointer' : 'opacity-60 cursor-not-allowed'
              }`}
              title={available ? opt.description : UNAVAILABLE_REASON[opt.key]}
            >
              <input
                type="checkbox"
                checked={available && overlays[opt.key]}
                disabled={!available}
                onChange={() => toggle(opt.key)}
                className="w-3.5 h-3.5 rounded border-gray-600 bg-gray-700 text-blue-500 focus:ring-blue-500 focus:ring-offset-0 cursor-pointer disabled:cursor-not-allowed"
                data-testid={`atmosphere-toggle-${opt.key}`}
                aria-label={`Toggle ${opt.label.toLowerCase()} indicator`}
                aria-describedby={available ? undefined : reasonId}
              />
              <span className="text-xs text-gray-200">{opt.label}</span>
            </label>
            {!available && (
              <p id={reasonId} className="px-2 pb-1 text-[11px] leading-snug text-gray-400">
                {UNAVAILABLE_REASON[opt.key]}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}
