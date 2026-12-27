import { describe, it, expect } from 'vitest'
import {
  getBuildingHeight,
  getMethodBasedHeight,
  getContainmentHeight,
  getFootprintScale,
  FLOOR_HEIGHT,
} from './heightUtils'

describe('getBuildingHeight', () => {
  it('returns FLOOR_HEIGHT for depth 0', () => {
    expect(getBuildingHeight(0)).toBe(FLOOR_HEIGHT)
  })
  it('uses FLOOR_HEIGHT per depth level', () => {
    expect(getBuildingHeight(2)).toBe(3 * FLOOR_HEIGHT)
  })
  it('handles undefined depth', () => {
    expect(getBuildingHeight(undefined)).toBe(FLOOR_HEIGHT)
  })
})

describe('getMethodBasedHeight', () => {
  it('falls back to depth-based height when no methods', () => {
    expect(getMethodBasedHeight(0, 1)).toBe(getBuildingHeight(1))
  })
  it('uses log2 for method count', () => {
    expect(getMethodBasedHeight(3, 0)).toBeGreaterThan(FLOOR_HEIGHT)
  })
})

describe('getContainmentHeight', () => {
  it('minimum 1 floor', () => {
    expect(getContainmentHeight(0)).toBeGreaterThan(0)
  })
  it('scales with method count', () => {
    expect(getContainmentHeight(5)).toBeGreaterThan(getContainmentHeight(1))
  })
})

describe('getFootprintScale', () => {
  it('returns 1.0 for zero value', () => {
    expect(
      getFootprintScale(
        { metadata: { label: 'x', path: 'x.ts', properties: { methodCount: 0 } } },
        { encoding: 'methodCount' }
      )
    ).toBe(1.0)
  })
  it('returns > 1.0 for positive value', () => {
    expect(
      getFootprintScale(
        { metadata: { label: 'x', path: 'x.ts', properties: { methodCount: 10 } } },
        { encoding: 'methodCount' }
      )
    ).toBeGreaterThan(1.0)
  })
})
