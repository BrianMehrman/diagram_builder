/**
 * What the engine makes of a big new root file (story 14-13)
 */

import { describe, expect, it } from 'vitest'
import { createRepoGraph } from '../testing/repoGraph'
import { toPlacement, type Placement } from '../placementMemory'
import type { CityPlan } from './districtPlacement'
import { isRootOverflow, shownDistrictId, TOP_FOLDER } from './layoutKeys'
import { RadialCityLayoutEngine } from './radialCityLayout'

const engine = new RadialCityLayoutEngine()
const small = Object.fromEntries([
  ...['a.ts', 'b.ts', 'c.ts', 'd.ts'].map((name) => [name, 3] as const),
  ...['src/x.ts', 'src/y.ts', 'lib/z.ts'].map((name) => [name, 5] as const),
])
const before = createRepoGraph({ files: small })
// 100 functions: a plot of the largest size
const after = createRepoGraph({ files: { ...small, 'huge.ts': 100 } })

describe('RadialCityLayoutEngine: a big new root file', () => {
  const first = engine.layout(before)
  const memory = toPlacement(first.metadata?.plan as CityPlan)
  const city = engine.layout(after, { memory })

  it('keeps every known file where it was', () => {
    for (const [id, position] of first.positions) expect(city.positions.get(id)).toEqual(position)
  })

  it('draws the file in an extra district of the root, with its ground and arc', () => {
    const extra = city.districts.filter((d) => isRootOverflow(d.id))
    expect(extra).toHaveLength(1)
    expect(extra[0]?.blocks.map((b) => b.fileId)).toEqual(['file:/repo/huge.ts'])
    expect(city.metadata?.districtArcs).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: extra[0]?.id, nodeCount: 1 })])
    )
    // The functions on the plot are placed, too
    expect(city.positions.has('function:/repo/huge.ts:fn99')).toBe(true)
    // The center keeps its root files, and only those
    const center = city.districts.find((d) => d.id === TOP_FOLDER)
    expect(center?.blocks).toHaveLength(4)
  })

  it('never shows the id of the extra district: it is the root', () => {
    const id = city.districts.find((d) => isRootOverflow(d.id))?.id ?? ''
    expect(id).not.toBe('')
    expect(shownDistrictId(id)).toBe(TOP_FOLDER)
    expect(shownDistrictId('src')).toBe('src')
    expect(shownDistrictId('src/lib')).toBe('src/lib')
  })

  it('builds the same city again from the stored one, also after JSON', () => {
    const stored = JSON.parse(JSON.stringify(toPlacement(city.metadata?.plan as CityPlan)))
    const again = engine.layout(after, { memory: stored as Placement })
    expect(again.positions).toEqual(city.positions)
    expect(again.districts).toEqual(city.districts)
  })

  it.each([0.2, 0.6, 2])('has the file in its district at density %f', (density) => {
    const drawn = engine.layout(after, { memory, density })
    expect(drawn.districts.find((d) => isRootOverflow(d.id))?.blocks).toHaveLength(1)
  })
})
