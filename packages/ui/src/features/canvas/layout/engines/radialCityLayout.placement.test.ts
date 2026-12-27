/**
 * What the engine makes of a plan: that coupling and density reach the city (story 13-7)
 */

import { describe, expect, it } from 'vitest'
import type { IVMNode } from '../../../../shared/types'
import { createRepoGraph } from '../testing/repoGraph'
import { overlapsIn, pathsOf } from '../testing/plotInputs'
import type { HierarchicalLayoutResult } from '../types'
import { toPlacement } from '../placementMemory'
import type { CityPlan } from './districtPlacement'
import { folderOf } from './layoutKeys'
import { RadialCityLayoutEngine } from './radialCityLayout'

const engine = new RadialCityLayoutEngine()
const paths = pathsOf({ folders: 12, count: 17, rings: 3, top: 3 })
const imports = paths.flatMap((path, i): Array<[string, string]> => {
  const other = paths[i + 8]
  return other && folderOf(other) === folderOf(path) ? [[path, other]] : []
})
const graph = createRepoGraph({
  files: Object.fromEntries(paths.map((path, i) => [path, (i * 5) % 30])),
  imports,
})
const library = (id: string): IVMNode => ({
  id,
  type: 'module',
  lod: 0,
  position: { x: 0, y: 0, z: 0 },
  metadata: { label: id, path: id, properties: { isExternal: true } },
})

const blocksOf = (city: HierarchicalLayoutResult) => city.districts.flatMap((d) => d.blocks)
const overlaps = (city: HierarchicalLayoutResult) =>
  overlapsIn({
    districts: new Map(),
    plots: new Map(
      blocksOf(city).map(({ fileId, position: { x, z }, footprint }) => [
        fileId,
        { x, z, size: footprint.width, district: '' },
      ])
    ),
  })
const cityRadius = (city: HierarchicalLayoutResult) =>
  Math.max(...city.districts.map((d) => d.arc.outerRadius))

describe('RadialCityLayoutEngine: placement', () => {
  it('uses the edges of the graph to place the files', () => {
    const meanDistance = (city: HierarchicalLayoutResult) =>
      imports.reduce((sum, [from, to]) => {
        const a = city.positions.get(`file:/repo/${from}`)
        const b = city.positions.get(`file:/repo/${to}`)
        return sum + (a && b ? Math.hypot(a.x - b.x, a.z - b.z) : NaN)
      }, 0) / imports.length
    const without = engine.layout({ ...graph, edges: [] })
    expect(meanDistance(engine.layout(graph))).toBeLessThanOrEqual(0.8 * meanDistance(without))
  })

  it.each([0.2, 0.5, 1, 2, 5])('overlaps no plots at density %f', (density) => {
    const city = engine.layout(graph, { density })
    expect(blocksOf(city)).toHaveLength(paths.length)
    expect(overlaps(city)).toEqual([])
  })

  it('changes the distances with density, not the plots', () => {
    const [tight, normal, wide] = [0.2, 1, 2].map((density) => engine.layout(graph, { density }))
    if (!tight || !normal || !wide) throw new Error('no layout')
    expect(cityRadius(tight)).toBeLessThan(cityRadius(normal))
    expect(cityRadius(wide)).toBeCloseTo(2 * cityRadius(normal))
    const footprints = (city: HierarchicalLayoutResult) => blocksOf(city).map((b) => b.footprint)
    expect(footprints(tight)).toEqual(footprints(normal))
    expect(footprints(wide)).toEqual(footprints(normal))
  })

  it.each([0.2, 1, 3])('puts the libraries outside the last ring at density %f', (density) => {
    const nodes = [...graph.nodes, library('react'), library('zod')]
    const city = engine.layout({ ...graph, nodes }, { density })
    for (const id of ['react', 'zod']) {
      const { x, z } = city.positions.get(id) ?? { x: 0, z: 0 }
      expect(Math.hypot(x, z)).toBeGreaterThan(cityRadius(city) + 5)
    }
  })

  it('gives the same plan to remember at every density, and builds the same city from it', () => {
    const [tight, normal] = [0.2, 1].map((density) => engine.layout(graph, { density }))
    const plan = normal?.metadata?.plan as CityPlan
    expect(tight?.metadata?.plan).toEqual(plan)
    const again = engine.layout(graph, { memory: toPlacement(plan) })
    expect(again.positions).toEqual(normal?.positions)
    expect(again.districts).toEqual(normal?.districts)
  })

  it('gives nodes without a file their own plot in their folder', () => {
    const lost: IVMNode = {
      id: 'lost',
      type: 'function',
      lod: 0,
      position: { x: 0, y: 0, z: 0 },
      metadata: { label: 'lost', path: '/repo/folder0/gone.ts' },
    }
    const city = engine.layout({ ...graph, nodes: [...graph.nodes, lost] })
    const folder = city.districts.find((d) => d.id === 'folder0')
    const plot = folder?.blocks.find((b) => b.children.some((c) => c.nodeId === 'lost'))
    expect(plot?.fileId).toBe('folder0/__orphans__')
    expect(overlaps(city)).toEqual([])
  })
})
