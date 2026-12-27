import { describe, it, expect } from 'vitest'
import { CELL_CORE_RATIO, deriveViewMode } from './deriveViewMode'
import { buildEnvelopeIndex, type Envelope } from './structureEnvelopes'

/** A structure 4 wide, 10 high and 6 deep, standing on the ground at (10, 0, 20) */
const TOWER: Envelope = {
  id: 'tower',
  min: { x: 8, y: 0, z: 17 },
  max: { x: 12, y: 10, z: 23 },
}
/** Another one a short walk to the east */
const SHED: Envelope = {
  id: 'shed',
  min: { x: 16, y: 0, z: 18 },
  max: { x: 18, y: 2, z: 20 },
}

const index = buildEnvelopeIndex([TOWER, SHED])

describe('deriveViewMode', () => {
  it('says city when there is nothing to be inside of', () => {
    expect(deriveViewMode({ x: 10, y: 5, z: 20 }, buildEnvelopeIndex([]))).toBe('city')
  })

  it('says building just inside the envelope, away from its middle', () => {
    // 0.5 inside the east wall; the core only reaches 1 from the middle
    expect(deriveViewMode({ x: 11.5, y: 5, z: 20 }, index)).toBe('building')
  })

  it('says city just outside the envelope, on every side', () => {
    expect(deriveViewMode({ x: 12.01, y: 5, z: 20 }, index)).toBe('city')
    expect(deriveViewMode({ x: 7.99, y: 5, z: 20 }, index)).toBe('city')
    expect(deriveViewMode({ x: 10, y: 5, z: 23.01 }, index)).toBe('city')
    expect(deriveViewMode({ x: 10, y: 5, z: 16.99 }, index)).toBe('city')
    expect(deriveViewMode({ x: 10, y: -0.01, z: 20 }, index)).toBe('city')
  })

  it('counts the surface as inside', () => {
    expect(deriveViewMode({ x: 12, y: 5, z: 20 }, index)).toBe('building')
    expect(deriveViewMode({ x: 8, y: 0, z: 17 }, index)).toBe('building')
    expect(deriveViewMode({ x: 10, y: 10, z: 20 }, index)).toBe('building')
  })

  it('says city above the roof', () => {
    expect(deriveViewMode({ x: 10, y: 10.01, z: 20 }, index)).toBe('city')
    expect(deriveViewMode({ x: 10, y: 60, z: 20 }, index)).toBe('city')
  })

  it('says city between two structures', () => {
    expect(deriveViewMode({ x: 14, y: 1, z: 19 }, index)).toBe('city')
  })

  it('finds the second structure too', () => {
    expect(deriveViewMode({ x: 17, y: 1.9, z: 19 }, index)).toBe('building')
  })

  it('says cell in the inner core, which is half the size around the middle', () => {
    expect(CELL_CORE_RATIO).toBe(0.5)
    // Middle is (10, 5, 20); the core reaches 1 in x, 2.5 in y and 1.5 in z
    expect(deriveViewMode({ x: 10, y: 5, z: 20 }, index)).toBe('cell')
    expect(deriveViewMode({ x: 11, y: 7.5, z: 21.5 }, index)).toBe('cell')
  })

  it('says building just outside the core in any one direction', () => {
    expect(deriveViewMode({ x: 11.01, y: 5, z: 20 }, index)).toBe('building')
    expect(deriveViewMode({ x: 10, y: 7.51, z: 20 }, index)).toBe('building')
    expect(deriveViewMode({ x: 10, y: 2.49, z: 20 }, index)).toBe('building')
    expect(deriveViewMode({ x: 10, y: 5, z: 21.51 }, index)).toBe('building')
  })

  it('finds a structure that spans several grid cells', () => {
    const wide: Envelope = { id: 'wide', min: { x: -50, y: 0, z: -3 }, max: { x: 50, y: 4, z: 3 } }
    const wideIndex = buildEnvelopeIndex([wide])
    expect(deriveViewMode({ x: -47, y: 2, z: 2.5 }, wideIndex)).toBe('building')
    expect(deriveViewMode({ x: 20, y: 2, z: 0 }, wideIndex)).toBe('cell')
  })

  it('finds structures at negative coordinates', () => {
    const far: Envelope = {
      id: 'far',
      min: { x: -31, y: 0, z: -21 },
      max: { x: -29, y: 2, z: -19 },
    }
    expect(deriveViewMode({ x: -30, y: 1, z: -20 }, buildEnvelopeIndex([far]))).toBe('cell')
  })

  it('prefers the deeper reading when envelopes overlap', () => {
    const roof: Envelope = { id: 'roof', min: { x: 9, y: 8, z: 19 }, max: { x: 11, y: 11, z: 21 } }
    expect(deriveViewMode({ x: 10, y: 9.5, z: 20 }, buildEnvelopeIndex([TOWER, roof]))).toBe('cell')
  })
})
