import { describe, expect, it } from 'vitest'
import { nearestItems } from './nearestItems'

const items = [10, 1, 5, 3].map((x) => ({ id: `at-${x}`, position: { x, y: 0, z: 0 } }))
const camera = { x: 0, y: 0, z: 0 }

describe('nearestItems', () => {
  it('returns the closest items first, up to the limit', () => {
    const result = nearestItems(items, camera, () => true, 2, 100)
    expect(result.map((i) => i.id)).toEqual(['at-1', 'at-3'])
  })

  it('skips items that are out of view, so the limit goes to visible ones', () => {
    const result = nearestItems(items, camera, (p) => p.x > 2, 2, 100)
    expect(result.map((i) => i.id)).toEqual(['at-3', 'at-5'])
  })

  it('skips items beyond the maximum distance', () => {
    expect(nearestItems(items, camera, () => true, 10, 4).map((i) => i.id)).toEqual([
      'at-1',
      'at-3',
    ])
  })
})
