/**
 * Camera values by the distance to the nearest structure
 *
 * Far from every structure the camera has the values it always had, made for crossing a city:
 * a near plane of 0.1, 50 units a second in fly mode, a normal zoom. Close to a structure
 * (about 2.5 wide) those are too coarse: the near plane cuts through a room the camera touches,
 * and a held key crosses a building in a twentieth of a second. So all three shrink as the
 * camera nears a structure, in the same logarithmic ramp: each halving of the distance changes
 * them by about the same factor, so they feel right at every scale in between.
 *
 * Pure: the hook `useInteriorCamera` reads the distance and applies the result.
 */

/** What the canvas always used; Canvas3D takes them from here so the two cannot drift apart */
export const DEFAULT_NEAR = 0.1
export const DEFAULT_MOVE_SPEED = 50
export const DEFAULT_ZOOM_SPEED = 1

/**
 * Inside, at the walls. Near 0.02: the corners of the picture are cut at about 1.6 times that
 * (3 cm), and the thin ground layers (0.005 apart) still stay apart. Speed 3 crosses a building
 * in under a second. Zoom speed: orbit's dolly is already a share of the distance to its target
 * (so it is fine when the target is close); only a far target needs it, and it must not make a
 * close target sluggish, so it is halved only.
 */
export const INTERIOR_NEAR = 0.02
export const INTERIOR_MOVE_SPEED = 3
export const INTERIOR_ZOOM_SPEED = 0.5

/**
 * Beyond this distance the defaults hold exactly: ten buildings' widths, so the overview of even
 * a small codebase (30 or more from its nearest structure) is at city scale
 */
export const INTERIOR_OUTER_DISTANCE = 25

/** Keeps the logarithm finite at 0, and is about where "at the wall" stops mattering */
const RAMP_OFFSET = 0.5

const RAMP_LENGTH = Math.log(1 + INTERIOR_OUTER_DISTANCE / RAMP_OFFSET)

export interface InteriorCameraParams {
  near: number
  moveSpeed: number
  zoomSpeed: number
}

const defaults = (): InteriorCameraParams => ({
  near: DEFAULT_NEAR,
  moveSpeed: DEFAULT_MOVE_SPEED,
  zoomSpeed: DEFAULT_ZOOM_SPEED,
})

/** The value between the interior and the default, `along` (0..1) the ramp, in equal ratios */
const between = (inside: number, outside: number, along: number): number =>
  inside * (outside / inside) ** along

export function interiorCameraParams(distanceToNearestStructure: number): InteriorCameraParams {
  // No structure (or no reading) means the city scale
  if (Number.isNaN(distanceToNearestStructure)) return defaults()
  if (distanceToNearestStructure >= INTERIOR_OUTER_DISTANCE) return defaults()
  const distance = Math.max(distanceToNearestStructure, 0)
  const along = Math.log(1 + distance / RAMP_OFFSET) / RAMP_LENGTH
  return {
    near: between(INTERIOR_NEAR, DEFAULT_NEAR, along),
    moveSpeed: between(INTERIOR_MOVE_SPEED, DEFAULT_MOVE_SPEED, along),
    zoomSpeed: between(INTERIOR_ZOOM_SPEED, DEFAULT_ZOOM_SPEED, along),
  }
}
