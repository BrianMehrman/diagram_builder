/**
 * What a stored city placement may contain. The UI makes placements and the API stores them for
 * everyone in the workspace, so both check them against the same limits.
 */

/** Raise it when the layout rules change so much that old cities should be planned again */
export const PLACEMENT_VERSION = 2

export const PLACEMENT_LIMITS = {
  /** From the middle of the city, in each direction, and for the size of a plot */
  distance: 20_000,
  /** Radians. A little more than a circle, for rounding. */
  angle: 6.3,
} as const
