import { computeGlowStrength } from '../../components/atmosphere/coverageGlowUtils'
import type { DrawnBuilding } from '../../components/buildings/drawnBuilding'
import { seededRandom } from '../../layout/seededRandom'

const MOST_FIREFLIES = 14

/**
 * Places around a plant, more for better coverage by the same scale as the city's glow. None for
 * low coverage. They never move, and are the same every time.
 */
export function placeFireflies(
  { center, width, height }: DrawnBuilding,
  coverage: number,
  key: string
): Array<[number, number, number]> {
  const random = seededRandom(`fireflies ${key}`)
  const count = Math.ceil(computeGlowStrength(coverage) * MOST_FIREFLIES)
  return Array.from({ length: count }, () => {
    const angle = random() * 2 * Math.PI
    // Around the leaves rather than inside them
    const distance = width * (0.5 + random() * 0.35)
    const y = center.y - height / 2 + height * (0.3 + random() * 0.8)
    return [center.x + Math.cos(angle) * distance, y, center.z + Math.sin(angle) * distance]
  })
}
