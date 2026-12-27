import { describe, it, expect } from 'vitest'
import { cityPoints, frameCity } from './cityFraming'
import type { IVMGraph } from '../../shared/types'

describe('frameCity', () => {
  it('looks at the middle of the city from above and in front', () => {
    const view = frameCity([
      { x: 0, y: 0, z: 0 },
      { x: 100, y: 0, z: 0 },
    ])
    // The city is 100 wide: the camera stands 85 away, 60% of it up and 50% of it back
    expect(view.target).toEqual({ x: 50, y: 0, z: 0 })
    expect(view.position.x).toBe(50)
    expect(view.position.y).toBeCloseTo(51)
    expect(view.position.z).toBeCloseTo(42.5)
  })

  it('uses the diagonal of the ground when it is longer than the height', () => {
    const view = frameCity([
      { x: 0, y: 0, z: 0 },
      { x: 30, y: 0, z: 40 },
    ])
    expect(view.position.y).toBeCloseTo(50 * 0.85 * 0.6)
  })

  it('never comes closer than 10, and works for a city with nothing in it', () => {
    const view = frameCity([])
    expect(view.target).toEqual({ x: 0, y: 0, z: 0 })
    expect(view.position).toEqual({ x: 0, y: 6, z: 5 })
    expect(frameCity([{ x: 3, y: 1, z: 3 }]).position.y).toBeCloseTo(1 + 6)
  })
})

describe('cityPoints', () => {
  const graph = {
    nodes: [
      { id: 'a', position: { x: 1, y: 2, z: 3 } },
      { id: 'b', position: null },
    ],
  } as unknown as IVMGraph

  it('prefers the places of the layout', () => {
    const layout = new Map([['a', { x: 9, y: 9, z: 9 }]])
    expect(cityPoints(layout, graph)).toEqual([{ x: 9, y: 9, z: 9 }])
  })

  it('falls back to the positions the parser gave, until a layout is there', () => {
    expect(cityPoints(new Map(), graph)).toEqual([{ x: 1, y: 2, z: 3 }])
    expect(cityPoints(new Map(), null)).toEqual([])
  })
})
