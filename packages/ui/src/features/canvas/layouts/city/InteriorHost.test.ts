import { describe, it, expect } from 'vitest'
import { toMembrane } from './InteriorHost'
import { WALL_REST } from '../../interior/membraneCrossFade'

describe('toMembrane', () => {
  it('keeps both ends exact: no interior and a solid wall, all interior and the faint wall', () => {
    expect(toMembrane(0)).toEqual({ interior: 0, wall: 1 })
    expect(toMembrane(1)).toEqual({ interior: 1, wall: WALL_REST })
  })

  it('moves in a limited number of steps, so a structure draws again only for a new step', () => {
    const steps = new Set(Array.from({ length: 1001 }, (_, i) => toMembrane(i / 1000).interior))
    expect(steps.size).toBeLessThanOrEqual(25)
    expect(steps.size).toBeGreaterThan(10)
  })

  it('goes with the wall that matches the step', () => {
    for (let i = 0; i <= 100; i++) {
      const { interior, wall } = toMembrane(i / 100)
      expect(wall).toBeCloseTo(1 - interior * (1 - WALL_REST), 10)
    }
  })
})
