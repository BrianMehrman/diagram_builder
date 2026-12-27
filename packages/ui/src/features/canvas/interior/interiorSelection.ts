/**
 * Which structures show their interior
 *
 * Only the structures within reach of the camera, the nearest first and never more than a fixed
 * number, so what interiors cost does not grow with the size of the city.
 */

import {
  distanceToEnvelope,
  envelopesWithin,
  type EnvelopeIndex,
} from '../hooks/structureEnvelopes'
import { MEMBRANE_REACH } from './membraneCrossFade'
import type { Position3D } from '../../../shared/types'

/** The most interiors drawn at once */
export const MAX_INTERIORS = 12

export interface InteriorChoice {
  range: number
  max: number
}

/** Walking around: the interior of a structure shows from the reach of its membrane */
export const INTERIOR_CHOICE: InteriorChoice = { range: MEMBRANE_REACH, max: MAX_INTERIORS }
/** X-ray: the interiors show from outside, from further away */
export const XRAY_CHOICE: InteriorChoice = { range: 60, max: MAX_INTERIORS }

/** Ids of the chosen structures, nearest first (the id decides a tie) */
export function chooseInteriors(
  index: EnvelopeIndex,
  camera: Position3D,
  { range, max }: InteriorChoice,
  accepts: (id: string) => boolean
): string[] {
  const near: Array<{ id: string; distance: number }> = []
  for (const envelope of envelopesWithin(index, camera, range)) {
    if (!accepts(envelope.id)) continue
    const distance = distanceToEnvelope(camera, envelope)
    if (distance < range) near.push({ id: envelope.id, distance })
  }
  near.sort((a, b) => a.distance - b.distance || (a.id < b.id ? -1 : 1))
  return near.slice(0, max).map(({ id }) => id)
}
