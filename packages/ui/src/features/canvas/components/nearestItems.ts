import type { Position3D } from '../../../shared/types'

/** The closest visible items to the camera, nearest first */
export function nearestItems<T extends { position: Position3D }>(
  items: T[],
  camera: Position3D,
  isInView: (position: Position3D) => boolean,
  limit: number,
  maxDistance: number
): T[] {
  const candidates: { item: T; distanceSq: number }[] = []
  for (const item of items) {
    const { x, y, z } = item.position
    const distanceSq = (x - camera.x) ** 2 + (y - camera.y) ** 2 + (z - camera.z) ** 2
    if (distanceSq <= maxDistance ** 2 && isInView(item.position)) {
      candidates.push({ item, distanceSq })
    }
  }
  return candidates
    .sort((a, b) => a.distanceSq - b.distanceSq)
    .slice(0, limit)
    .map(({ item }) => item)
}
