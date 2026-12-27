/**
 * deriveViewMode
 *
 * Where the camera is, as the HUD tells it: over the city, inside a structure, or deep inside
 * one. Nothing is switched by it; the world is always the same one.
 */

import { envelopesNear, type Envelope, type EnvelopeIndex } from './structureEnvelopes'
import type { ViewMode } from '../store'
import type { Position3D } from '../../../shared/types'

/** The inner core of an envelope is this part of its size, around its middle, in every direction */
export const CELL_CORE_RATIO = 0.5

const isInside = (p: Position3D, { min, max }: Envelope): boolean =>
  p.x >= min.x && p.x <= max.x && p.y >= min.y && p.y <= max.y && p.z >= min.z && p.z <= max.z

function isInCore(p: Position3D, { min, max }: Envelope): boolean {
  const near = (value: number, low: number, high: number) =>
    Math.abs(value - (low + high) / 2) <= ((high - low) * CELL_CORE_RATIO) / 2
  return near(p.x, min.x, max.x) && near(p.y, min.y, max.y) && near(p.z, min.z, max.z)
}

/** The surface of an envelope counts as inside */
export function deriveViewMode(cameraPosition: Position3D, envelopes: EnvelopeIndex): ViewMode {
  let mode: ViewMode = 'city'
  for (const envelope of envelopesNear(envelopes, cameraPosition)) {
    if (!isInside(cameraPosition, envelope)) continue
    if (isInCore(cameraPosition, envelope)) return 'cell'
    mode = 'building'
  }
  return mode
}
