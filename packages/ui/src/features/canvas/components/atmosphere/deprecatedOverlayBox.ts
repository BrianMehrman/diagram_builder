import type { DrawnBuilding } from '../buildings/drawnBuilding'

/**
 * How far the overlay stands off the walls on every side. Too small and the walls win the depth
 * test at a distance (z-fighting), which hid the overlay completely.
 */
export const OVERLAY_MARGIN = 0.08

/** The box the deprecated overlay fills: the drawn building, grown by the margin on every side */
export function getDeprecatedOverlayBox(building: DrawnBuilding): DrawnBuilding {
  return {
    ...building,
    width: building.width + OVERLAY_MARGIN * 2,
    height: building.height + OVERLAY_MARGIN * 2,
    depth: building.depth + OVERLAY_MARGIN * 2,
    roofY: building.roofY + OVERLAY_MARGIN,
  }
}
