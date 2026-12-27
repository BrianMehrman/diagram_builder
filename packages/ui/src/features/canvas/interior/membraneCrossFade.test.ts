import { describe, it, expect } from 'vitest'
import {
  MEMBRANE_REACH,
  WALL_REST,
  isWallClickThrough,
  membraneCrossFade,
} from './membraneCrossFade'

const samples = Array.from({ length: 201 }, (_, i) => (i / 200) * (MEMBRANE_REACH * 1.5))

describe('membraneCrossFade', () => {
  it('is all wall and no interior from beyond the reach', () => {
    expect(membraneCrossFade(MEMBRANE_REACH)).toEqual({ wallOpacity: 1, interiorFade: 0 })
    expect(membraneCrossFade(MEMBRANE_REACH * 10)).toEqual({ wallOpacity: 1, interiorFade: 0 })
    expect(membraneCrossFade(Infinity)).toEqual({ wallOpacity: 1, interiorFade: 0 })
  })

  it('is all interior and a faint wall at the surface and inside', () => {
    expect(membraneCrossFade(0)).toEqual({ wallOpacity: WALL_REST, interiorFade: 1 })
    expect(membraneCrossFade(-3)).toEqual({ wallOpacity: WALL_REST, interiorFade: 1 })
  })

  it('never goes back as the camera comes nearer', () => {
    let last = membraneCrossFade(samples[samples.length - 1]!)
    for (const distance of [...samples].reverse()) {
      const now = membraneCrossFade(distance)
      expect(now.interiorFade).toBeGreaterThanOrEqual(last.interiorFade)
      expect(now.wallOpacity).toBeLessThanOrEqual(last.wallOpacity)
      last = now
    }
  })

  it('has no jump: a small step in distance is a small step in both values', () => {
    const step = MEMBRANE_REACH / 1000
    for (const distance of samples) {
      const a = membraneCrossFade(distance)
      const b = membraneCrossFade(distance + step)
      expect(Math.abs(a.interiorFade - b.interiorFade)).toBeLessThan(0.01)
      expect(Math.abs(a.wallOpacity - b.wallOpacity)).toBeLessThan(0.01)
    }
  })

  it('keeps the walls and the interior complementary', () => {
    for (const distance of samples) {
      const { wallOpacity, interiorFade } = membraneCrossFade(distance)
      expect(wallOpacity).toBeCloseTo(1 - interiorFade * (1 - WALL_REST), 10)
    }
  })

  it('lets clicks through a wall that has faded, and only then', () => {
    expect(isWallClickThrough(1)).toBe(false)
    expect(isWallClickThrough(membraneCrossFade(MEMBRANE_REACH - 0.1).wallOpacity)).toBe(false)
    expect(isWallClickThrough(membraneCrossFade(0).wallOpacity)).toBe(true)
  })
})
