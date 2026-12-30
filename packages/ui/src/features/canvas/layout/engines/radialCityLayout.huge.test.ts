/**
 * Files with thousands of things in a city (story 14-15): the plots stay apart, also in a stored
 * city where a file grew, and what is not drawn can still be found.
 */

import { describe, expect, it } from 'vitest'
import { createRepoGraph } from '../testing/repoGraph'
import { coupleWithin, offGround, overlapsIn, pathsOf, toPlots } from '../testing/plotInputs'
import { planFromMemory, toPlacement } from '../placementMemory'
import { flattenHierarchicalLayout } from '../hierarchicalUtils'
import { MAX_DRAWN_CHILDREN } from './blockLayoutUtils'
import { withDensity } from './cityDensity'
import { planCity, type CityPlan } from './districtPlacement'
import { RadialCityLayoutEngine } from './radialCityLayout'

const engine = new RadialCityLayoutEngine()

function expectSound(plan: CityPlan | null) {
  if (!plan) throw new Error('The city would be planned again')
  for (const density of [1, 0.6, 0.2]) {
    const drawn = withDensity(plan, density)
    expect(overlapsIn(drawn), `overlaps at ${density}`).toEqual([])
    expect(offGround(drawn), `off its ground at ${density}`).toEqual([])
  }
}

describe('very large plots', () => {
  const paths = pathsOf({ folders: 6, count: 8, rings: 2, top: 4 })
  const coupling = coupleWithin(paths, 2)
  const files = toPlots(paths)
  const withSizes = (sizes: Record<number, number>) =>
    files.map((file, i) => ({ ...file, size: sizes[i] ?? file.size }))

  it.each([
    ['in the root', { 0: 130 }],
    ['in a folder', { 10: 130 }],
    ['in several folders', { 0: 90, 5: 130, 6: 112.5, 14: 130, 30: 27.5 }],
  ])('do not overlap in a new city: %s', (_, sizes: Record<number, number>) => {
    expectSound(planCity(withSizes(sizes), coupling))
  })

  it.each([
    ['in the root', { 0: 130 }],
    ['in a folder', { 10: 130 }],
    ['in several folders', { 0: 90, 5: 130, 6: 112.5, 14: 130, 30: 27.5 }],
  ])('do not overlap when they grew in a stored city: %s', (_, sizes: Record<number, number>) => {
    expectSound(planFromMemory(withSizes(sizes), coupling, toPlacement(planCity(files, coupling))))
  })

  it('leave no new file on top of them: the place of a new file keeps clear of a large plot', () => {
    const before = withSizes({ 0: 130, 10: 130 })
    const stored = toPlacement(planCity(before, coupling))
    const added = [...'abcdefgh'].flatMap((name) => [
      { key: `${name}.ts`, district: '.', depth: 0, size: 6 },
      { ...before[10]!, key: `${before[10]!.district}/${name}.ts`, size: 6 },
    ])
    expectSound(planFromMemory([...before, ...added], coupling, stored))
  })
})

describe('a file with 10,000 children', () => {
  const graph = createRepoGraph({ files: { 'src/a.ts': 3, 'src/huge.ts': 10_000, 'b.ts': 2 } })
  const start = performance.now()
  const city = engine.layout(graph)
  const duration = performance.now() - start
  const block = city.districts
    ?.flatMap(({ blocks }) => blocks)
    .find(({ fileId }) => fileId.endsWith('huge.ts'))

  it('gets a plot of 130 and is laid out in under a second', () => {
    expect(block?.footprint).toEqual({ width: 130, depth: 130 })
    expect(duration).toBeLessThan(1000)
  })

  it('draws the maximum and counts the rest', () => {
    expect(block?.children).toHaveLength(MAX_DRAWN_CHILDREN)
    expect(block?.hiddenCount).toBe(10_000 - MAX_DRAWN_CHILDREN)
    const others = city.districts?.flatMap(({ blocks }) => blocks).filter((b) => b !== block)
    expect(others?.every((other) => other.hiddenCount === undefined)).toBe(true)
  })

  it('gives what is not drawn the place of its file, for edges, search and the mini map', () => {
    const drawn = new Set(block?.children.map(({ nodeId }) => nodeId))
    const hidden = graph.nodes.filter(
      ({ id, type }) => type === 'function' && id.includes('huge') && !drawn.has(id)
    )
    expect(hidden).toHaveLength(10_000 - MAX_DRAWN_CHILDREN)
    const flat = flattenHierarchicalLayout(city)
    for (const { id } of hidden) expect(flat.get(id)).toEqual(block?.position)
  })
})
