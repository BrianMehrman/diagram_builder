import { describe, it, expect } from 'vitest'
import { buildEnvelopeIndex, type Envelope } from '../hooks/structureEnvelopes'
import { MEMBRANE_REACH } from './membraneCrossFade'
import { chooseInteriors, INTERIOR_CHOICE, MAX_INTERIORS, XRAY_CHOICE } from './interiorSelection'

const box = (id: string, x: number, z: number): Envelope => ({
  id,
  min: { x: x - 1.25, y: 0, z: z - 1.25 },
  max: { x: x + 1.25, y: 6, z: z + 1.25 },
})
const all = () => true
const camera = { x: 0, y: 3, z: 0 }

describe('chooseInteriors', () => {
  it('chooses the structures within the range, nearest first', () => {
    const index = buildEnvelopeIndex([box('b', 5, 0), box('a', 0, 0), box('far', 40, 0)])
    expect(chooseInteriors(index, camera, INTERIOR_CHOICE, all)).toEqual(['a', 'b'])
  })

  it('measures the range to the box, not to the middle', () => {
    // The middle is 9 away, the wall 7.75: out of the reach of 6
    const index = buildEnvelopeIndex([box('out', 9, 0), box('in', 7, 0)])
    // The wall of 'in' is 5.75 away
    expect(chooseInteriors(index, camera, INTERIOR_CHOICE, all)).toEqual(['in'])
  })

  it('finds a structure in the next grid cell', () => {
    // Its box begins in another 8 x 8 cell than the camera
    const index = buildEnvelopeIndex([box('next', 7, 0)])
    expect(chooseInteriors(index, { x: 0.5, y: 3, z: 0 }, INTERIOR_CHOICE, all)).toEqual(['next'])
  })

  it('never chooses more than the maximum, however crowded', () => {
    const crowd = Array.from({ length: 400 }, (_, i) => box(`s${i}`, (i % 20) * 0.1, i * 0.01))
    const chosen = chooseInteriors(buildEnvelopeIndex(crowd), camera, INTERIOR_CHOICE, all)
    expect(chosen).toHaveLength(MAX_INTERIORS)
    // The nearest ones stay
    expect(chosen[0]).toBe('s0')
  })

  it('leaves out what the caller does not accept', () => {
    const index = buildEnvelopeIndex([box('fn', 0, 0), box('class', 4, 0)])
    expect(chooseInteriors(index, camera, INTERIOR_CHOICE, (id) => id === 'class')).toEqual([
      'class',
    ])
  })

  it('reaches further in x-ray mode, but still has a maximum', () => {
    const row = Array.from({ length: 100 }, (_, i) => box(`s${i}`, 10 + i * 3, 0))
    const index = buildEnvelopeIndex(row)
    expect(chooseInteriors(index, camera, INTERIOR_CHOICE, all)).toEqual([])
    const chosen = chooseInteriors(index, camera, XRAY_CHOICE, all)
    expect(chosen).toHaveLength(MAX_INTERIORS)
    expect(chosen[0]).toBe('s0')
    expect(XRAY_CHOICE.range).toBeGreaterThan(MEMBRANE_REACH)
  })

  it('chooses nothing from high above the city', () => {
    const index = buildEnvelopeIndex([box('a', 0, 0)])
    expect(chooseInteriors(index, { x: 0, y: 200, z: 0 }, INTERIOR_CHOICE, all)).toEqual([])
  })

  it('chooses the same structures in the same order every time', () => {
    const tie = buildEnvelopeIndex([box('b', 4, 0), box('a', -4, 0)])
    expect(chooseInteriors(tie, camera, INTERIOR_CHOICE, all)).toEqual(['a', 'b'])
  })
})
