import { describe, it, expect } from 'vitest'
import { buildOutlineGeometry, OUTLINE_CORNERS } from './xrayOutlineGeometry'

const box = { id: 'a', min: { x: 1, y: 0, z: 2 }, max: { x: 4, y: 6, z: 5 } }

describe('buildOutlineGeometry', () => {
  it('draws 12 edges for a box, and 12 more for each further box', () => {
    const one = buildOutlineGeometry([box]).getAttribute('position')
    const two = buildOutlineGeometry([box, { ...box, id: 'b' }]).getAttribute('position')
    expect(one.count).toBe(OUTLINE_CORNERS)
    expect(two.count).toBe(2 * OUTLINE_CORNERS)
  })

  it('has no corner outside the box, all 8 corners, and only edges that follow an axis', () => {
    const position = buildOutlineGeometry([box]).getAttribute('position')
    const corners = new Set<string>()
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
      expect([1, 4]).toContain(x)
      expect([0, 6]).toContain(y)
      expect([2, 5]).toContain(z)
      corners.add(`${x},${y},${z}`)
    }
    expect(corners.size).toBe(8)
    for (let i = 0; i < position.count; i += 2) {
      const differing = ['X', 'Y', 'Z'].filter(
        (axis) => position[`get${axis as 'X'}`](i) !== position[`get${axis as 'X'}`](i + 1)
      )
      expect(differing).toHaveLength(1)
    }
  })

  it('makes an empty geometry from no boxes', () => {
    expect(buildOutlineGeometry([]).getAttribute('position').count).toBe(0)
  })
})
