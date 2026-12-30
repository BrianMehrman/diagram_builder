/**
 * Legend of the method colours (Story 14-10): what blue, amber, gray and green mean, and where
 * the active skin draws them. The colours come from the same palette as the rooms and clusters.
 */

import { useId } from 'react'
import { useSkin } from '../skins'
import { VISIBILITY_HEX, type VisibilityKey } from '../visibilityPalette'

export function VisibilityLegend() {
  const { title, where, constructorLabel } = useSkin().texts.visibility
  const rows: ReadonlyArray<{ key: VisibilityKey; label: string }> = [
    { key: 'public', label: 'Public' },
    { key: 'protected', label: 'Protected' },
    { key: 'private', label: 'Private' },
    { key: 'constructor', label: constructorLabel },
  ]
  const headingId = useId()

  return (
    <div className="mt-2 border-t border-gray-700 pt-2">
      <h3 id={headingId} className="text-xs text-gray-400 mb-1">
        {title}
      </h3>
      <p className="text-xs text-gray-400 mb-1">{where}</p>
      <ul aria-labelledby={headingId} className="flex flex-col gap-0.5">
        {rows.map(({ key, label }) => (
          <li key={key} className="flex items-center gap-1.5 text-xs text-gray-400">
            <span style={{ color: VISIBILITY_HEX[key] }} aria-hidden="true">
              ●
            </span>
            <span>{label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
