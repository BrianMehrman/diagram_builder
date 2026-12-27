/**
 * City framing
 *
 * Where the camera stands to see the whole city. The canvas frames the city when its layout
 * changes, and Home brings the camera back to the same view.
 */

import type { IVMGraph, Position3D } from '../../shared/types'

export interface CameraView {
  position: Position3D
  target: Position3D
}

/** The city is looked at from this far, as part of its size, but never from closer than 10 */
const DISTANCE_RATIO = 0.85
const MIN_DISTANCE = 10
/** The camera stands up and back from the middle by these parts of the distance */
const HEIGHT_RATIO = 0.6
const BACK_RATIO = 0.5

/** What the whole city is made of: the layout, or the parser's positions until there is one */
export function cityPoints(
  layoutPositions: ReadonlyMap<string, Position3D>,
  graph: Pick<IVMGraph, 'nodes'> | null
): Position3D[] {
  if (layoutPositions.size > 0) return Array.from(layoutPositions.values())
  return (graph?.nodes ?? []).flatMap((node) => (node.position ? [node.position] : []))
}

/** An empty city is looked at around the origin */
export function frameCity(points: readonly Position3D[]): CameraView {
  const first = points[0] ?? { x: 0, y: 0, z: 0 }
  const min = { ...first }
  const max = { ...first }
  for (const { x, y, z } of points) {
    min.x = Math.min(min.x, x)
    max.x = Math.max(max.x, x)
    min.y = Math.min(min.y, y)
    max.y = Math.max(max.y, y)
    min.z = Math.min(min.z, z)
    max.z = Math.max(max.z, z)
  }
  const center = {
    x: (min.x + max.x) / 2,
    y: (min.y + max.y) / 2,
    z: (min.z + max.z) / 2,
  }
  // Radial layouts spread over the ground, so its diagonal is the width
  const spread = Math.max(Math.hypot(max.x - min.x, max.z - min.z), max.y - min.y)
  const distance = Math.max(spread * DISTANCE_RATIO, MIN_DISTANCE)
  return {
    position: {
      x: center.x,
      y: center.y + distance * HEIGHT_RATIO,
      z: center.z + distance * BACK_RATIO,
    },
    target: center,
  }
}
