import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../layout/seededRandom'
import { placeFireflies } from './fireflies'
import { PLANT_LOOKS } from './plantKinds'
import { HEALTHY, toPlantItem, type PlantHealth } from './plantItems'
import { growBlossoms, growFruits, growPlant } from './treeGeometry'

const SIZE = { width: 2.5, height: 13 }
const plant = growPlant('tree', SIZE, 6, seededRandom('a'))
const fruits = growFruits(plant, seededRandom('b'))
const blossoms = growBlossoms(SIZE, 1)
const item = (health: Partial<PlantHealth> = {}) =>
  toPlantItem('a', { x: 0, y: 0, z: 0 }, PLANT_LOOKS.tree, plant, blossoms, {
    ...HEALTHY,
    ...health,
  })
const colors = (health: Partial<PlantHealth> = {}) => item(health).clumps.map((c) => c.color)
const redness = (color = '#000000') =>
  parseInt(color.slice(1, 3), 16) - parseInt(color.slice(3, 5), 16)

describe('toPlantItem', () => {
  it('has no leaves when it is bare, whatever else is true, but keeps its blossoms', () => {
    const bare = item({ isBare: true, hasNewGrowth: true, blight: 0.45 })
    expect(bare.clumps).toEqual(item().clumps.slice(-1))
    expect(bare.limbs).toHaveLength(plant.limbs.length)
    expect(bare.limbs[0]?.color).not.toBe(item().limbs[0]?.color)
  })

  it('has fresh leaves in the upper half only', () => {
    const [plain, fresh] = [colors(), colors({ hasNewGrowth: true })]
    const changed = plain.map((color, i) => color !== fresh[i])
    // Six clumps from the bottom to the top, then the blossom
    expect(changed).toEqual([false, false, false, true, true, true, false])
  })

  it('withers more in a more complex folder', () => {
    const [healthy, some, most] = [0, 0.15, 0.45].map((blight) => redness(colors({ blight })[0]))
    expect(some).toBeGreaterThan(healthy!)
    expect(most).toBeGreaterThan(some!)
  })

  it('bears fruit on the leaves', () => {
    expect(fruits).toHaveLength(3)
    expect(item({ fruits }).clumps).toHaveLength(item().clumps.length + 3)
    for (const { center } of fruits) {
      const distances = plant.clumps.map(
        (clump) =>
          Math.hypot(...center.map((value, i) => value - clump.center[i]!)) / clump.scale[0]
      )
      expect(Math.min(...distances)).toBeLessThan(1)
    }
  })
})

describe('placeFireflies', () => {
  const box = { ...SIZE, depth: 2.5, center: { x: 5, y: 6.5, z: 0 }, roofY: 13 }
  const count = (coverage: number) => placeFireflies(box, coverage, 'a').length

  it('has more for better coverage, and none for low coverage', () => {
    expect([0, 30].map(count)).toEqual([0, 0])
    expect(count(60)).toBeGreaterThan(0)
    expect(count(80)).toBeGreaterThan(count(60))
    expect(count(100)).toBeGreaterThan(count(80))
  })

  it('puts them around the plant, always in the same places', () => {
    expect(placeFireflies(box, 90, 'a')).toEqual(placeFireflies(box, 90, 'a'))
    for (const [x, y, z] of placeFireflies(box, 100, 'a')) {
      expect(Math.hypot(x - 5, z)).toBeGreaterThanOrEqual(1.25)
      expect(Math.hypot(x - 5, z)).toBeLessThan(2.5)
      expect(y).toBeGreaterThan(0)
    }
  })
})
