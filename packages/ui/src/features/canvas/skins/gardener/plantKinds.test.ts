import { describe, expect, it } from 'vitest'
import { conformanceGraph, NODE_OF_KIND } from '../conformanceFixtures'
import { getSoilColor, plantKind, plantLook } from './plantKinds'

const nodeOf = (kind: keyof typeof NODE_OF_KIND) =>
  conformanceGraph.nodes.find(({ id }) => id === NODE_OF_KIND[kind])!

describe('plantKind', () => {
  it.each([
    ['class', 'tree'],
    ['base class', 'oldGrowth'],
    ['abstract class', 'abstract'],
    ['interface', 'birch'],
    ['enum', 'stones'],
    ['function', 'sapling'],
    ['variable', 'mound'],
    ['external library', 'standingStone'],
  ] as const)('grows a %s as %s', (kind, plant) => {
    expect(plantKind(nodeOf(kind), kind === 'base class')).toBe(plant)
  })

  it('shows an abstract base class as abstract, like the city', () => {
    expect(plantKind(nodeOf('abstract class'), true)).toBe('abstract')
  })
})

describe('plantLook', () => {
  it('colors the stone of a known kind of service', () => {
    const library = nodeOf('external library')
    const database = {
      ...library,
      metadata: {
        ...library.metadata,
        properties: { isExternal: true, infrastructureType: 'database' },
      },
    }
    expect(plantLook(database, 'standingStone').clumps).not.toEqual(
      plantLook(library, 'standingStone').clumps
    )
  })
})

describe('getSoilColor', () => {
  it('depends on the name only', () => {
    expect(getSoilColor('src/a')).toBe(getSoilColor('src/a'))
    expect(new Set(['a', 'b', 'c', 'd', 'e'].map(getSoilColor)).size).toBeGreaterThan(1)
  })
})
