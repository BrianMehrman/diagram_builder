/**
 * Membrane crossing
 *
 * How the walls of a structure and its interior trade places as the camera comes near. A pure
 * function of the distance to the structure's box, so there is no state to jump: crossing the
 * surface completes the change, and the walls never go below a faint rest value.
 */

/** Beyond this distance from the surface nothing of the interior shows */
export const MEMBRANE_REACH = 6

/** What is left of the wall when the camera is at or inside the surface */
export const WALL_REST = 0.12

/** A wall this faint no longer takes clicks: the rooms behind it do */
const CLICK_THROUGH_BELOW = 0.6

export interface MembraneFade {
  wallOpacity: number
  interiorFade: number
}

/** 0 at the edge of the reach, 1 at the surface, easing at both ends */
function ease(distance: number): number {
  const t = Math.min(Math.max(1 - distance / MEMBRANE_REACH, 0), 1)
  return t * t * (3 - 2 * t)
}

/** @param distanceToEnvelope - Distance to the box itself; 0 inside */
export function membraneCrossFade(distanceToEnvelope: number): MembraneFade {
  const interiorFade = Number.isNaN(distanceToEnvelope) ? 0 : ease(distanceToEnvelope)
  return { wallOpacity: 1 - interiorFade * (1 - WALL_REST), interiorFade }
}

export const isWallClickThrough = (wallOpacity: number): boolean =>
  wallOpacity < CLICK_THROUGH_BELOW
