/**
 * A big new file in the root of a small city (14-13)
 */

import { PLACEMENT_LIMITS, findPlacementProblem } from '@diagram-builder/core'
import { describe, expect, it } from 'vitest'
import { withDensity } from './engines/cityDensity'
import { planCity, plotsOverlap, type CityPlan, type PlotInput } from './engines/districtPlacement'
import { isRootOverflow, TOP_FOLDER } from './engines/layoutKeys'
import { parsePlacement, planFromMemory, toPlacement, type Placement } from './placementMemory'
import { coupleWithin, offGround, overlapsIn, pathsOf, toPlots } from './testing/plotInputs'

/** 33 files: 5 in the root and 28 in 4 folders on 2 rings */
const paths = pathsOf({ folders: 4, count: 7, rings: 2, top: 5 })
/** The root files are small and close together, so a plot of size 20 does not fit the center */
const files = toPlots(paths).map((file, i) =>
  file.district === TOP_FOLDER ? { ...file, size: 6 + (i % 3) * 2 } : file
)
const coupling = coupleWithin(paths, 3)
const city = planCity(files, coupling)
const memory = toPlacement(city)

const bigRootFile = (name: string): PlotInput => ({ key: name, district: '.', depth: 0, size: 20 })
const moved = (before: CityPlan, after: CityPlan) =>
  [...before.plots].flatMap(([key, { x, z }]) => {
    const now = after.plots.get(key)
    return !now || now.x !== x || now.z !== z ? [key] : []
  })
/** The next city; null (a new plan from nothing) fails the test */
function next(now: PlotInput[], before: Placement = memory): CityPlan {
  const plan = planFromMemory(now, coupling, before)
  if (!plan) throw new Error('planFromMemory gave up: the city would be planned again')
  return plan
}
/** What the app can use: no overlaps, on its ground, every arc within the circle, storable */
function expectSound(plan: CityPlan) {
  for (const density of [1, 0.6, 0.2]) {
    const drawn = withDensity(plan, density)
    expect(overlapsIn(drawn), `overlaps at ${density}`).toEqual([])
    expect(offGround(drawn), `off its ground at ${density}`).toEqual([])
  }
  const all = [...plan.plots.values()]
  for (const [i, a] of all.entries()) {
    for (const b of all.slice(i + 1)) expect(plotsOverlap(a, b)).toBe(false)
  }
  for (const area of plan.districts.values()) {
    expect(area.arcEnd).toBeLessThanOrEqual(2 * Math.PI)
    expect(area.arcEnd).toBeLessThanOrEqual(PLACEMENT_LIMITS.angle)
  }
  const stored = toPlacement(plan)
  expect(findPlacementProblem(JSON.parse(JSON.stringify(stored)))).toBeNull()
  expect(parsePlacement(JSON.parse(JSON.stringify(stored)))).not.toBeNull()
}

describe('a big new file in the root (14-13)', () => {
  it('AC-1: one such file moves none of the 33 files (at most 3 allowed)', () => {
    expect(files).toHaveLength(33)
    const now = [...files, bigRootFile('huge.ts')]
    const plan = next(now)
    expect(moved(city, plan).length).toBeLessThanOrEqual(3)
    expect(moved(city, plan)).toEqual([])
    expect(plan.plots.has('huge.ts')).toBe(true)
    expectSound(plan)
  })

  it('AC-2: three such files move at most 4 of the 33', () => {
    const now = [
      ...files,
      bigRootFile('huge1.ts'),
      bigRootFile('huge2.ts'),
      bigRootFile('huge3.ts'),
    ]
    const plan = next(now)
    expect(moved(city, plan).length).toBeLessThanOrEqual(4)
    expect(moved(city, plan)).toEqual([])
    expectSound(plan)
  })

  it('puts only the files without room in the extra district; the rest stay in the center', () => {
    const small = { key: 'tiny.ts', district: '.', depth: 0, size: 4 }
    const now = [...files, small, bigRootFile('huge.ts')]
    const plan = next(now)
    expect(plan.plots.get('tiny.ts')?.district).toBe(TOP_FOLDER)
    const huge = plan.plots.get('huge.ts')
    expect(isRootOverflow(huge?.district ?? '')).toBe(true)
    expect(plan.districts.has(huge?.district ?? '')).toBe(true)
    expectSound(plan)
  })

  it('AC-4: the next import knows them (0 moved), also after a JSON round trip', () => {
    const now = [...files, bigRootFile('huge.ts')]
    const plan = next(now)
    const stored = parsePlacement(JSON.parse(JSON.stringify(toPlacement(plan))))
    expect(stored).not.toBeNull()
    const again = next(now, stored ?? memory)
    expect(moved(plan, again)).toEqual([])
    expect(again).toEqual(plan)
    // And the same input gives the same city
    expect(next([...now].reverse())).toEqual(plan)
  })

  it('a later import adds another large root file: nothing known moves', () => {
    const now = [...files, bigRootFile('huge.ts')]
    const plan = next(now)
    const more = [...now, bigRootFile('huge2.ts'), bigRootFile('huge3.ts')]
    const later = next(more, toPlacement(plan))
    expect(moved(plan, later)).toEqual([])
    expectSound(later)
    const third = next(
      [...more, bigRootFile('huge4.ts'), bigRootFile('huge5.ts')],
      toPlacement(later)
    )
    expect(moved(later, third)).toEqual([])
    expectSound(third)
  })

  it('a remembered root file that grew and no longer fits the center goes to the extra district', () => {
    const smallest = files.find(({ district, size }) => district === '.' && size <= 8)
    expect(smallest).toBeDefined()
    const now = files.map((file) => (file === smallest ? { ...file, size: 20 } : file))
    const plan = next(now)
    const others = moved(city, plan).filter((key) => key !== smallest?.key)
    expect(others).toEqual([])
    expectSound(plan)
  })

  it('a grown file in the extra district that no longer fits there leaves the others in place', () => {
    const sized = (key: string, size: number): PlotInput => ({ ...bigRootFile(key), size })
    const base = [
      ...files,
      ...[0, 1, 2, 3].map((i) => bigRootFile(`big${i}.ts`)),
      sized('m.ts', 18),
    ]
    const plan = next(base)
    expect(isRootOverflow(plan.plots.get('m.ts')?.district ?? '')).toBe(true)
    let relocated = 0
    for (const grown of [20]) {
      const now = base.map((file) => (file.key === 'm.ts' ? { ...file, size: grown } : file))
      const later = next(now, toPlacement(plan))
      expect(moved(plan, later).filter((key) => key !== 'm.ts')).toEqual([])
      expect(later.plots.get('m.ts')?.size).toBe(grown)
      if (moved(plan, later).length > 0) relocated++
      expectSound(later)
    }
    // Only the grown file got another place
    expect(relocated).toBe(1)
  })

  it('deleting the extra files leaves no district behind', () => {
    const plan = next([...files, bigRootFile('huge.ts')])
    const back = next(files, toPlacement(plan))
    expect([...back.districts.keys()].filter(isRootOverflow)).toEqual([])
    expect(moved(city, back)).toEqual([])
    expect(back.districts.size).toBe(city.districts.size)
  })

  it('a new folder and a root overflow in the same import do not overlap', () => {
    const folder = toPlots(pathsOf({ folders: 1, count: 12 }).map((p) => `fresh/${p}`))
    const now = [...files, bigRootFile('huge.ts'), ...folder]
    const plan = next(now)
    expect(moved(city, plan)).toEqual([])
    expectSound(plan)
  })

  it('a city of only root files gets a first ring for the file that does not fit', () => {
    const rootFiles = toPlots(['a.ts', 'b.ts', 'c.ts', 'd.ts'], 6)
    const base = planCity(rootFiles, new Map())
    const plan = planFromMemory(
      [...rootFiles, bigRootFile('huge.ts')],
      new Map(),
      toPlacement(base)
    )
    expect(plan).not.toBeNull()
    if (!plan) return
    expect(moved(base, plan)).toEqual([])
    expect(isRootOverflow(plan.plots.get('huge.ts')?.district ?? '')).toBe(true)
    expect(plan.districts.size).toBe(2)
    expectSound(plan)
  })

  it('does not change the stored version', () => {
    expect(memory.version).toBe(2)
  })
})
