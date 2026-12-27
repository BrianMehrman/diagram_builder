import { describe, it, expect, vi } from 'vitest'
import { getCraneMaterial, disposeCraneMaterial } from './ConstructionCrane'
import { computeCraneDimensions } from './craneUtils'

describe('crane material', () => {
  it('is one material for every crane', () => {
    expect(getCraneMaterial()).toBe(getCraneMaterial())
  })

  it('can be freed, and is made again on next use', () => {
    const first = getCraneMaterial()
    const dispose = vi.spyOn(first, 'dispose')
    disposeCraneMaterial()
    expect(dispose).toHaveBeenCalledOnce()
    expect(getCraneMaterial()).not.toBe(first)
  })
})

describe('computeCraneDimensions', () => {
  it('sizes the crane from the building height, not from how high its plot stands', () => {
    const d = computeCraneDimensions(10)
    expect(d.poleHeight).toBeCloseTo(6)
    expect(d.armLength).toBeCloseTo(5)
    expect(d.hookLength).toBeCloseTo(1.5)
  })
})
