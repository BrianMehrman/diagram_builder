import { describe, expect, it } from 'vitest'
import type { IVMNode, Position3D } from '../../../../shared/types'
import { PLACEMENT_VERSION, type Placement } from '../placementMemory'
import { createRepoGraph } from '../testing/repoGraph'
import { LIBRARY_SPACING, planLibraries } from './externalZones'
import { RadialCityLayoutEngine } from './radialCityLayout'

const library = (name: string, infrastructureType = 'general'): IVMNode => ({
  id: `external:${name}`,
  type: 'module',
  lod: 2,
  position: { x: 0, y: 0, z: 0 },
  metadata: { label: name, path: name, properties: { isExternal: true, infrastructureType } },
})
const libraries = (count: number) =>
  Array.from({ length: count }, (_, i) => library(`lib${i}`, ['api', 'general', 'cache'][i % 3]))

const FILES = { 'a.ts': 2, 'src/b.ts': 3, 'src/c.ts': 1, 'src/x/d.ts': 4 }
const city = (nodes: IVMNode[], memory?: Placement, density = 1, files: object = FILES) => {
  const graph = createRepoGraph({ files: { ...files } })
  const { positions, metadata, districts } = new RadialCityLayoutEngine().layout(
    { ...graph, nodes: [...graph.nodes, ...nodes] },
    { density, memory: memory ?? null }
  )
  const radius = Math.max(...districts.map((d) => d.arc.outerRadius))
  return { positions, placement: metadata?.placement as Placement, radius }
}
const closest = (positions: Map<string, Position3D>, nodes: IVMNode[]) => {
  const spots = nodes.flatMap(({ id }) => positions.get(id) ?? [])
  expect(spots).toHaveLength(nodes.length)
  return Math.min(
    ...spots.flatMap((a, i) => spots.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z)))
  )
}
const moved = (before: Map<string, Position3D>, after: Map<string, Position3D>) =>
  [...before].filter(([id, p]) => after.get(id)?.x !== p.x || after.get(id)?.z !== p.z)

describe('external libraries', () => {
  it.each([1, 2, 7, 60, 400])('stand apart and outside the city: %i of them', (count) => {
    const nodes = libraries(count)
    for (const density of [0.2, 1, 3]) {
      const { positions, radius } = city(nodes, undefined, density)
      if (count > 1) expect(closest(positions, nodes)).toBeGreaterThan(LIBRARY_SPACING * 0.7)
      for (const { id } of nodes) {
        const { x, z } = positions.get(id) ?? { x: 0, z: 0 }
        expect(Math.hypot(x, z)).toBeGreaterThan(radius + 9)
      }
    }
  })

  it.each([1, 2, 30, 100])('do not move when one is added to %i', (count) => {
    const before = city(libraries(count))
    const nodes = [...libraries(count), library('aaa', 'database'), library('new', 'api')]
    const after = city(nodes, before.placement)
    expect(moved(before.positions, after.positions)).toEqual([])
    expect(closest(after.positions, nodes)).toBeGreaterThanOrEqual(LIBRARY_SPACING - 0.02)
  })

  it('do not move when another one is removed', () => {
    const before = city(libraries(9))
    const after = city(libraries(9).slice(1), before.placement)
    before.positions.delete('external:lib0')
    expect(moved(before.positions, after.positions)).toEqual([])
  })

  it('put a new one next to its own kind', () => {
    const before = city(libraries(30))
    const { positions } = city([...libraries(30), library('new', 'cache')], before.placement)
    const at = positions.get('external:new') ?? { x: 0, z: 0 }
    const distanceTo = (kind: number) =>
      Math.min(
        ...Array.from({ length: 10 }, (_, i) => {
          const p = positions.get(`external:lib${i * 3 + kind}`) ?? { x: 0, z: 0 }
          return Math.hypot(p.x - at.x, p.z - at.z)
        })
      )
    expect(distanceTo(2)).toBeLessThan(LIBRARY_SPACING * 2)
    expect(distanceTo(2)).toBeLessThan(distanceTo(0))
  })

  it('make room, all by the same distance, when the city grows up to them', () => {
    const nodes = libraries(12)
    const before = planLibraries(nodes, '/repo', 50)
    const same = planLibraries(nodes, '/repo', 59, before)
    expect(same).toEqual(before)
    const after = planLibraries(nodes, '/repo', 100, before)
    for (const [id, spot] of before) {
      const now = after.get(id) ?? { x: 0, z: 0 }
      expect(Math.hypot(now.x, now.z)).toBeCloseTo(110, 1)
      expect(Math.atan2(now.z, now.x)).toBeCloseTo(Math.atan2(spot.z, spot.x), 2)
    }
  })

  it('are planned again with a city that is planned again', () => {
    const { placement } = city(libraries(5))
    const other = { 'other/a.ts': 1, 'other/b.ts': 1, 'other/c.ts': 1 }
    expect(city(libraries(5), placement, 1, other).placement).toEqual(
      city(libraries(5), undefined, 1, other).placement
    )
  })

  it('are remembered in the placement', () => {
    const { placement } = city(libraries(3))
    expect(placement.version).toBe(PLACEMENT_VERSION)
    expect(placement.libraries.map(([id]) => id).sort()).toEqual([
      'external:lib0',
      'external:lib1',
      'external:lib2',
    ])
  })
})
