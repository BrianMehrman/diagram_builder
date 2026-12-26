import { describe, it, expect } from 'vitest'
import { buildCoverageGlow, computeGlowStrength, GLOW_MARGIN } from './coverageGlowUtils'
import type { DrawnBuilding } from '../buildings/drawnBuilding'

const building: DrawnBuilding = {
  width: 2,
  height: 4,
  depth: 3,
  center: { x: 10, y: 2, z: -5 },
  roofY: 4,
}

describe('computeGlowStrength', () => {
  it('is 0 for untested and missing data, rising to 1', () => {
    expect(computeGlowStrength(null)).toBe(0)
    expect(computeGlowStrength(0)).toBe(0)
    expect(computeGlowStrength(30)).toBe(0)
    expect(computeGlowStrength(55)).toBeGreaterThan(0)
    expect(computeGlowStrength(55)).toBeLessThan(computeGlowStrength(90))
    expect(computeGlowStrength(100)).toBe(1)
  })
})

describe('buildCoverageGlow', () => {
  it('adds one instance only for buildings that are covered', () => {
    const data = buildCoverageGlow([
      { coverage: 95, building },
      { coverage: 10, building },
      { coverage: null, building },
      { coverage: 60, building },
    ])
    expect(data.count).toBe(2)
    expect(data.matrices.length).toBe(32)
    expect(data.colors.length).toBe(6)
  })

  it('wraps the building, a little larger on every side', () => {
    const { matrices } = buildCoverageGlow([{ coverage: 100, building }])
    expect(matrices[0]).toBeCloseTo(2 + GLOW_MARGIN * 2)
    expect(matrices[5]).toBeCloseTo(4 + GLOW_MARGIN * 2)
    expect(matrices[10]).toBeCloseTo(3 + GLOW_MARGIN * 2)
    expect([matrices[12], matrices[13], matrices[14]]).toEqual([10, 2, -5])
  })

  it('shines brighter for better coverage', () => {
    const { colors } = buildCoverageGlow([
      { coverage: 50, building },
      { coverage: 100, building },
    ])
    expect(colors[3]!).toBeGreaterThan(colors[0]!)
  })

  it('has no instances for an empty city', () => {
    expect(buildCoverageGlow([]).count).toBe(0)
  })
})
