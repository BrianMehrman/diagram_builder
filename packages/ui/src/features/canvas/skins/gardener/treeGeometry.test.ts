import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../layout/seededRandom'
import type { PlantKind } from './plantKinds'
import { growBlossoms, growPlant } from './treeGeometry'

const SIZE = { width: 2.5, height: 9 }
const grow = (kind: PlantKind, methods = 4, key = 'class:src/a.ts:A', size = SIZE) =>
  growPlant(kind, size, methods, seededRandom(key))

const KINDS: PlantKind[] = [
  'tree',
  'oldGrowth',
  'abstract',
  'birch',
  'sapling',
  'mound',
  'stones',
  'standingStone',
]

describe('growPlant', () => {
  it('grows the same plant for the same node, and another one for another node', () => {
    expect(grow('tree')).toEqual(grow('tree'))
    expect(grow('tree')).not.toEqual(grow('tree', 4, 'class:src/b.ts:B'))
  })

  it.each(['tree', 'oldGrowth', 'abstract', 'birch'] as const)(
    'gives a %s one clump of leaves per method, and at least one',
    (kind) => {
      expect([0, 1, 5, 40].map((methods) => grow(kind, methods).clumps.length)).toEqual([
        1, 1, 5, 40,
      ])
    }
  )

  it.each(KINDS)('keeps a %s inside the box of its building', (kind) => {
    const sizes = [SIZE, { width: 2.5, height: 3 }, { width: 1.5, height: 1 }]
    for (const size of sizes) {
      for (const methods of [0, 1, 2, 12]) {
        for (const { center, scale } of grow(kind, methods, `${kind}${methods}`, size).clumps) {
          expect(Math.hypot(center[0], center[2]) + scale[0]).toBeLessThanOrEqual(
            size.width / 2 + 1e-9
          )
          expect(center[1] + scale[1]).toBeLessThanOrEqual(size.height + 1e-9)
          expect(center[1] - scale[1]).toBeGreaterThanOrEqual(-1e-9)
        }
      }
    }
  })

  it('has a trunk from the ground to the top clump', () => {
    const { limbs, clumps } = grow('tree')
    const [trunk] = limbs
    expect(trunk!.center[1] - trunk!.scale[1] / 2).toBeCloseTo(0)
    expect(trunk!.center[1] + trunk!.scale[1] / 2).toBeCloseTo(clumps.at(-1)!.center[1])
  })

  it('has a thicker trunk for a base class', () => {
    expect(grow('oldGrowth').limbs[0]!.scale[0]).toBeGreaterThan(grow('tree').limbs[0]!.scale[0])
  })
})

describe('growBlossoms', () => {
  it('stacks one smaller blossom per level on top of the plant', () => {
    const blossoms = growBlossoms(SIZE, 2)
    expect(blossoms).toHaveLength(2)
    expect(blossoms[0]!.center[1]).toBeGreaterThan(SIZE.height)
    expect(blossoms[1]!.scale[0]).toBeLessThan(blossoms[0]!.scale[0])
    expect(growBlossoms(SIZE, 0)).toEqual([])
  })
})
