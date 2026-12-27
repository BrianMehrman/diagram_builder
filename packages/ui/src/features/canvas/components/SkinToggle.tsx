/**
 * SkinToggle Component
 *
 * Shows the same codebase as a city or as a garden. In the top bar, so that it is always there.
 * The S key does the same.
 */

import { skins } from '../skins'
import { chooseSkin } from '../skins/skinPreference'
import { useCanvasStore } from '../store'

export function SkinToggle() {
  const activeSkin = useCanvasStore((s) => s.activeSkin)
  // The debug layout and the older building and cell views have no skins
  const hasSkins = useCanvasStore(
    (s) => s.parseResult !== null && s.activeLayout === 'city' && s.viewMode === 'city'
  )
  if (!hasSkins) return null

  return (
    <div
      role="group"
      aria-label="Skin"
      data-testid="active-skin"
      data-value={activeSkin}
      className="flex rounded bg-gray-700 p-0.5"
    >
      {Object.values(skins).map(({ id, label, icon, description }) => (
        <button
          key={id}
          onClick={() => chooseSkin(id)}
          aria-pressed={activeSkin === id}
          title={`${description} (S)`}
          data-testid={`skin-${id}`}
          className={`min-h-[40px] px-3 rounded text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
            activeSkin === id ? 'bg-blue-600 text-white' : 'text-gray-200 hover:bg-gray-600'
          }`}
        >
          <span aria-hidden="true">{icon}</span> {label}
        </button>
      ))}
    </div>
  )
}
