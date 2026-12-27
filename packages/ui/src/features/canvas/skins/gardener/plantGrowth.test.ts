import { describe, it, expect } from 'vitest'
import { methodClumps, plantMethodCount } from './plantGrowth'
import { growPlant } from './treeGeometry'
import { relativeId } from '../../layout/engines/layoutKeys'
import { seededRandom } from '../../layout/seededRandom'
import { interiorGraph } from '../../interior/interiorFixtures'
import { methodsByParent } from '../../interior/methodIndex'
import type { PlantKind } from './plantKinds'

const size = { width: 2.5, height: 9 }
const trio = interiorGraph.nodes.find(({ id }) => id === 'Trio')!
const rootPath = interiorGraph.metadata.rootPath

describe('methodClumps', () => {
  it('finds the clumps the garden grows, for every kind of tree', () => {
    const kinds: PlantKind[] = ['tree', 'oldGrowth', 'abstract', 'birch']
    for (const kind of kinds) {
      const grown = growPlant(kind, size, 3, seededRandom(relativeId(trio.id, rootPath))).clumps
      expect(methodClumps(trio, size, 3, rootPath)).toEqual(grown)
    }
  })

  it('has a clump for every method', () => {
    expect(methodClumps(trio, size, 3, rootPath)).toHaveLength(3)
  })

  it('has one clump for a class without methods', () => {
    expect(methodClumps(trio, size, 0, rootPath)).toHaveLength(1)
  })

  it('grows the clumps from the bottom up, as the floors go', () => {
    const heights = methodClumps(trio, size, 5, rootPath).map(({ center }) => center[1])
    expect([...heights].sort((a, b) => a - b)).toEqual(heights)
  })
})

describe('plantMethodCount', () => {
  it('counts what the class says of itself, else the methods of the full graph', () => {
    const index = methodsByParent(interiorGraph)
    expect(plantMethodCount(trio, index.get('Trio'))).toBe(3)
    const empty = interiorGraph.nodes.find(({ id }) => id === 'Empty')!
    expect(plantMethodCount(empty, index.get('Empty'))).toBe(0)
    const told = { ...empty, metadata: { ...empty.metadata, properties: { methodCount: 4 } } }
    expect(plantMethodCount(told, index.get('Trio'))).toBe(4)
    const silent = { ...empty, metadata: { ...empty.metadata, properties: {} } }
    expect(plantMethodCount(silent, index.get('Trio'))).toBe(3)
  })
})
