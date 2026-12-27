import { describe, it, expect } from 'vitest'
import { planFlight } from './flightPlan'
import { deriveViewMode } from '../canvas/hooks/deriveViewMode'
import { buildEnvelopeIndex } from '../canvas/hooks/structureEnvelopes'
import type { IVMNode } from '../../shared/types'

/** A class 2.5 wide and deep and 6 high, standing at (10, 0, 20) */
const CLASS_BOX = {
  id: 'Tree',
  min: { x: 8.75, y: 0, z: 18.75 },
  max: { x: 11.25, y: 6, z: 21.25 },
}
const envelopes = buildEnvelopeIndex([CLASS_BOX])

const node = (id: string, type: IVMNode['type'], parentId?: string): IVMNode => ({
  id,
  type,
  metadata: { label: id, path: `${id}.ts`, properties: {} },
  lod: 1,
  position: { x: 500, y: 500, z: 500 }, // the parser's position, which is not in the city
  ...(parentId && { parentId }),
})

describe('planFlight', () => {
  it('stays outside for a file, a class or a function: 5 up and 10 in front', () => {
    const plan = planFlight({
      node: node('Tree', 'class'),
      position: { x: 10, y: 0, z: 20 },
      envelopes,
      layoutPositions: new Map(),
    })
    expect(plan?.position).toEqual({ x: 10, y: 5, z: 30 })
    expect(plan?.target).toEqual({ x: 10, y: 0, z: 20 })
    expect(deriveViewMode(plan!.position, envelopes)).toBe('city')
  })

  it('goes into the class that holds a method, whatever position the method was given', () => {
    const plan = planFlight({
      node: node('grow', 'method', 'Tree'),
      position: { x: 500, y: 500, z: 500 },
      envelopes,
      layoutPositions: new Map(),
    })
    expect(deriveViewMode(plan!.position, envelopes)).toBe('cell')
    expect(plan?.position.x).toBeCloseTo(10)
    expect(plan?.target.x).toBeCloseTo(10)
    expect(plan?.target.y).toBeCloseTo(3)
  })

  it('looks at the height of the method when the city has a place for it', () => {
    const plan = planFlight({
      node: node('grow', 'method', 'Tree'),
      position: { x: 10, y: 4.5, z: 20 },
      envelopes,
      layoutPositions: new Map([['grow', { x: 10, y: 4.5, z: 20 }]]),
    })
    expect(plan?.target.y).toBeCloseTo(4.5)
    expect(deriveViewMode(plan!.position, envelopes)).not.toBe('city')
  })

  it('ignores a place beside the structure, however well the height fits', () => {
    const plan = planFlight({
      node: node('grow', 'method', 'Tree'),
      position: { x: 90, y: 5.5, z: 90 },
      envelopes,
      layoutPositions: new Map([['grow', { x: 90, y: 5.5, z: 90 }]]),
    })
    expect(plan?.target.y).toBeCloseTo(3)
  })

  it('ignores a height outside of the structure', () => {
    const plan = planFlight({
      node: node('grow', 'method', 'Tree'),
      position: { x: 10, y: 90, z: 20 },
      envelopes,
      layoutPositions: new Map([['grow', { x: 10, y: 90, z: 20 }]]),
    })
    expect(plan?.target.y).toBeCloseTo(3)
    expect(deriveViewMode(plan!.position, envelopes)).not.toBe('city')
  })

  it('flies to the position it is given when the container has no envelope', () => {
    const plan = planFlight({
      node: node('grow', 'method', 'Elsewhere'),
      position: { x: 40, y: 0, z: 40 },
      envelopes,
      layoutPositions: new Map(),
    })
    expect(plan?.position).toEqual({ x: 40, y: 5, z: 50 })
    expect(plan?.target).toEqual({ x: 40, y: 0, z: 40 })
  })

  it('goes inside a method even when nobody knows a position for it', () => {
    const plan = planFlight({
      node: node('grow', 'method', 'Tree'),
      position: undefined,
      envelopes,
      layoutPositions: new Map(),
    })
    expect(plan && deriveViewMode(plan!.position, envelopes)).toBe('cell')
  })

  it('has nowhere to go for a node without any place', () => {
    const none = {
      node: node('Tree', 'class'),
      position: undefined,
      envelopes,
      layoutPositions: new Map(),
    }
    expect(planFlight(none)).toBeNull()
  })

  it('treats an unknown node like any other place', () => {
    const plan = planFlight({
      node: undefined,
      position: { x: 1, y: 2, z: 3 },
      envelopes,
      layoutPositions: new Map(),
    })
    expect(plan?.position).toEqual({ x: 1, y: 7, z: 13 })
  })
})
