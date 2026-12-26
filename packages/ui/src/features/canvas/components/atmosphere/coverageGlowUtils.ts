/**
 * Coverage glow data: one instance per well-tested building.
 *
 * The glow is a single instanced mesh, so drawing it costs one draw call and no lights, however
 * many buildings the city has. (A point light per building made every lit material loop over all
 * the lights, and each change in their number recompiled every shader.)
 */

import type { DrawnBuilding } from '../buildings/drawnBuilding'
import { computeLightIntensity, computeLightColor } from './coverageLightingUtils'

/** How far the glow shell stands off the walls (larger than the deprecated overlay margin) */
export const GLOW_MARGIN = 0.14
/** Highest brightness of the glow colour; the additive blend adds this much to the wall colour */
export const GLOW_MAX_BRIGHTNESS = 0.75
/** The intensity `computeLightIntensity` gives at 100% coverage */
const MAX_INTENSITY = 2

export interface CoverageGlowItem {
  coverage: number | null
  building: DrawnBuilding
}

export interface CoverageGlowData {
  count: number
  /** 16 floats per instance, column-major, as `InstancedMesh.instanceMatrix` expects */
  matrices: Float32Array
  /** 3 floats per instance (r, g, b), already scaled by how well the building is covered */
  colors: Float32Array
}

/** 0 for untested or unknown code, up to 1 for full coverage */
export function computeGlowStrength(coverage: number | null): number {
  return Math.min(1, computeLightIntensity(coverage) / MAX_INTENSITY)
}

function parseHex(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

export function buildCoverageGlow(items: readonly CoverageGlowItem[]): CoverageGlowData {
  const lit = items.filter((i) => computeGlowStrength(i.coverage) > 0)
  const matrices = new Float32Array(lit.length * 16)
  const colors = new Float32Array(lit.length * 3)

  lit.forEach(({ coverage, building }, i) => {
    const m = i * 16
    const sx = building.width + GLOW_MARGIN * 2
    const sy = building.height + GLOW_MARGIN * 2
    const sz = building.depth + GLOW_MARGIN * 2
    matrices[m] = sx
    matrices[m + 5] = sy
    matrices[m + 10] = sz
    matrices[m + 12] = building.center.x
    matrices[m + 13] = building.center.y
    matrices[m + 14] = building.center.z
    matrices[m + 15] = 1

    const [r, g, b] = parseHex(computeLightColor(coverage))
    const k = computeGlowStrength(coverage) * GLOW_MAX_BRIGHTNESS
    colors[i * 3] = r * k
    colors[i * 3 + 1] = g * k
    colors[i * 3 + 2] = b * k
  })

  return { count: lit.length, matrices, colors }
}
