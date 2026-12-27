import { useCanvasStore } from '../store'
import { computeXRayWallOpacity } from '../xrayUtils'

/**
 * How much of its wall a structure has left in x-ray mode: 1 when it is off. The number only
 * changes when x-ray is turned on or off, so the camera moving does not draw anything again.
 * A material that turns transparent because of it gets a `key` for that: three.js keeps the
 * shader of the opaque material, which ignores the opacity, until the material is a new one.
 */
export function useXRayWall(): number {
  return useCanvasStore((s) => computeXRayWallOpacity(s.isXRayMode, s.xrayOpacity))
}
