import { describe, it, expect } from 'vitest'
import { buildEnvelopeIndex, envelopesNear, envelopesOf } from './structureEnvelopes'
import {
  CLASS_DEPTH,
  CLASS_WIDTH,
  KIOSK_DEPTH,
  KIOSK_HEIGHT,
  KIOSK_WIDTH,
} from '../views/heightUtils'
import { BASE_CLASS_FOOTPRINT_MULTIPLIER } from '../views/colorUtils'
import type { PlacedNode } from '../layouts/city/placedNodes'
import type { IVMNode } from '../../../shared/types'

function node(
  id: string,
  type: IVMNode['type'],
  properties: Record<string, unknown> = {}
): IVMNode {
  return {
    id,
    type,
    metadata: { label: id, path: `${id}.ts`, properties },
    lod: 1,
    position: { x: 0, y: 0, z: 0 },
  }
}

const options = {
  encoding: 'methodCount' as const,
  incomingEdgeCounts: new Map(),
  baseClassIds: new Set<string>(),
}

describe('envelopesOf', () => {
  it('stands the box on the ground at the place of the node', () => {
    const placed: PlacedNode[] = [
      { node: node('shop', 'function'), position: { x: 10, y: 1, z: -4 } },
    ]
    const [envelope] = envelopesOf(placed, options)
    expect(envelope).toEqual({
      id: 'shop',
      min: { x: 10 - KIOSK_WIDTH / 2, y: 1, z: -4 - KIOSK_DEPTH / 2 },
      max: { x: 10 + KIOSK_WIDTH / 2, y: 1 + KIOSK_HEIGHT, z: -4 + KIOSK_DEPTH / 2 },
    })
  })

  it('gives a base class the wider footprint it has in the city', () => {
    const placed: PlacedNode[] = [{ node: node('Base', 'class'), position: { x: 0, y: 0, z: 0 } }]
    const [plain] = envelopesOf(placed, options)
    const [base] = envelopesOf(placed, { ...options, baseClassIds: new Set(['Base']) })
    expect(plain?.max.x).toBeCloseTo(CLASS_WIDTH / 2)
    expect(plain?.max.z).toBeCloseTo(CLASS_DEPTH / 2)
    expect(base?.max.x).toBeCloseTo((CLASS_WIDTH * BASE_CLASS_FOOTPRINT_MULTIPLIER) / 2)
  })

  it('grows the footprint with the chosen height encoding', () => {
    const placed: PlacedNode[] = [
      { node: node('Busy', 'class', { depth: 3 }), position: { x: 0, y: 0, z: 0 } },
    ]
    const byMethods = envelopesOf(placed, options)[0]
    const byDependencies = envelopesOf(placed, {
      ...options,
      encoding: 'dependencies',
      incomingEdgeCounts: new Map([['Busy', 40]]),
    })[0]
    expect(byDependencies?.max.x).toBeGreaterThan(byMethods?.max.x ?? Infinity)
  })
})

describe('envelopesNear', () => {
  it('only offers what touches the cell of the point', () => {
    const near = { id: 'near', min: { x: 1, y: 0, z: 1 }, max: { x: 2, y: 1, z: 2 } }
    const far = { id: 'far', min: { x: 500, y: 0, z: 500 }, max: { x: 501, y: 1, z: 501 } }
    const index = buildEnvelopeIndex([near, far])
    expect(envelopesNear(index, { x: 1.5, y: 0.5, z: 1.5 }).map((e) => e.id)).toEqual(['near'])
    expect(index.byId.get('far')).toBe(far)
  })

  it('stays fast for thousands of structures', () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({
      id: `n${i}`,
      min: { x: (i % 100) * 4, y: 0, z: Math.floor(i / 100) * 4 },
      max: { x: (i % 100) * 4 + 2, y: 3, z: Math.floor(i / 100) * 4 + 2 },
    }))
    const index = buildEnvelopeIndex(many)
    const start = performance.now()
    for (let i = 0; i < 10_000; i++)
      envelopesNear(index, { x: (i * 7) % 400, y: 1, z: (i * 13) % 200 })
    // Ten thousand lookups meet a handful of envelopes each, never the whole list
    expect(performance.now() - start).toBeLessThan(200)
    expect(envelopesNear(index, { x: 1, y: 1, z: 1 }).length).toBeLessThan(10)
  })
})
