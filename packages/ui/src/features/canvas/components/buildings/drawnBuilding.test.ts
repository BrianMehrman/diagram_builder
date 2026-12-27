import { describe, it, expect } from 'vitest'
import { getDrawnBuilding } from './drawnBuilding'
import { KIOSK_DEPTH, KIOSK_HEIGHT, KIOSK_WIDTH } from '../../views/heightUtils'
import type { IVMNode } from '../../../../shared/types'

function node(type: IVMNode['type'], properties: Record<string, unknown> = {}): IVMNode {
  return {
    id: `n-${type}`,
    type,
    metadata: { label: 'a.ts', path: 'src/a.ts', properties },
    lod: 1,
    position: { x: 0, y: 0, z: 0 },
  }
}

const onPlot = { x: 4, y: 0.1, z: -3 }

describe('getDrawnBuilding', () => {
  it('puts a function on its plot with the size of the kiosk that is drawn', () => {
    const drawn = getDrawnBuilding(node('function'), onPlot)
    expect([drawn.width, drawn.height, drawn.depth]).toEqual([
      KIOSK_WIDTH,
      KIOSK_HEIGHT,
      KIOSK_DEPTH,
    ])
    // FunctionShops draws the body at y + KIOSK_HEIGHT / 2
    expect(drawn.center).toEqual({ x: 4, y: 0.1 + KIOSK_HEIGHT / 2, z: -3 })
    expect(drawn.roofY).toBeCloseTo(0.1 + KIOSK_HEIGHT)
  })

  it('stands a class on the plot, not on the ground', () => {
    const drawn = getDrawnBuilding(node('class', { methodCount: 4 }), onPlot)
    expect(drawn.center.y).toBeCloseTo(0.1 + drawn.height / 2)
    expect(drawn.roofY).toBeCloseTo(0.1 + drawn.height)
  })

  it('takes the wider footprint of a base class', () => {
    const plain = getDrawnBuilding(node('class'), onPlot)
    const base = getDrawnBuilding(node('class'), onPlot, { isBaseClass: true })
    expect(base.width).toBeGreaterThan(plain.width)
    expect(base.depth).toBeGreaterThan(plain.depth)
  })

  it('takes the footprint the height encoding gives', () => {
    const busy = node('class', { changeCount: 50 })
    const plain = getDrawnBuilding(busy, onPlot)
    const encoded = getDrawnBuilding(busy, onPlot, {
      encodingOptions: { encoding: 'dependencies', incomingEdgeCount: 30 },
    })
    expect(encoded.width).not.toBe(plain.width)
  })
})
