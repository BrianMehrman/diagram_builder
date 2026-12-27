import { PLACEMENT_LIMITS } from '@diagram-builder/core'
import { describe, expect, it, vi } from 'vitest'
import { withDensity } from './engines/cityDensity'
import type { Coupling } from './engines/couplingOrder'
import { planCity, type CityPlan, type PlotInput } from './engines/districtPlacement'
import {
  parsePlacement,
  PLACEMENT_VERSION,
  planFromMemory,
  toPlacement,
  type Placement,
} from './placementMemory'
import { coupleWithin, offGround, overlapsIn, pathsOf, toPlots } from './testing/plotInputs'

const paths = pathsOf({ folders: 12, count: 16, rings: 3, top: 8 })
const files = toPlots(paths)
const coupling = coupleWithin(paths, 5)
const city = planCity(files, coupling)
const memory = toPlacement(city)
const FOLDERS = [...new Set(files.map((file) => file.district))]

/** The next city; fails when it is planned again from nothing */
function next(now: PlotInput[], before: Placement = memory, links: Coupling = coupling): CityPlan {
  const plan = planFromMemory(now, links, before)
  if (!plan) throw new Error('the city was planned again')
  return plan
}
/** Files of the first city that are somewhere else in the second */
const moved = (before: CityPlan, after: CityPlan) =>
  [...before.plots].flatMap(([key, { x, z }]) => {
    const now = after.plots.get(key)
    return !now || (now.x === x && now.z === z) ? [] : [key]
  })
const fileIn = (folder: string, name: string, size = 8): PlotInput => {
  const [file] = toPlots([folder === '.' ? name : `${folder}/${name}`], size)
  if (!file) throw new Error('no file')
  return file
}
/** At density 1 and at the tightest, where the distance between cells matters */
function expectSound(plan: CityPlan) {
  for (const density of [1, 0.6, 0.2]) {
    const drawn = withDensity(plan, density)
    expect(overlapsIn(drawn), `overlaps at ${density}`).toEqual([])
    expect(offGround(drawn), `off its ground at ${density}`).toEqual([])
  }
}

describe('planFromMemory', () => {
  it('gives back the same city when nothing changed, also for shuffled files', () => {
    expect(next(files)).toEqual(city)
    expect(next([...files].reverse())).toEqual(city)
  })

  it.each(FOLDERS)('moves no other file when one is added to %s', (folder) => {
    const added = fileIn(folder, 'new.ts')
    const plan = next([...files, added])
    expect(plan.plots.has(added.key)).toBe(true)
    expect(moved(city, plan)).toEqual([])
    expect(plan.districts).toEqual(city.districts)
    expectSound(plan)
  })

  it('puts a new file next to the files it is coupled to', () => {
    const friend = files.find((file) => file.district === 'folder0')?.key ?? ''
    const added = fileIn('folder0', 'new.ts', 4)
    const distance = (links: Coupling) => {
      const { plots } = next([...files, added], memory, links)
      const [a, b] = [plots.get(added.key), plots.get(friend)]
      return a && b ? Math.hypot(a.x - b.x, a.z - b.z) : NaN
    }
    const linked = new Map([[added.key, new Map([[friend, 1]])]])
    expect(distance(linked)).toBeLessThan(distance(new Map()))
  })

  it('moves at most 10% of the files over 20 imports that each add one', () => {
    let now = files
    let plan = city
    for (let i = 0; i < 20; i++) {
      now = [...now, fileIn(FOLDERS[(i * 5) % FOLDERS.length] ?? '.', `new${i}.ts`)]
      plan = next(now, toPlacement(plan))
      expect(plan.plots.size).toBe(now.length)
    }
    expect(moved(city, plan).length).toBeLessThanOrEqual(0.1 * files.length)
    expectSound(plan)
  })

  it('leaves a gap when a file is removed', () => {
    const removed = files[40]?.key ?? ''
    const plan = next(files.filter(({ key }) => key !== removed))
    expect(plan.plots.has(removed)).toBe(false)
    expect(moved(city, plan)).toEqual([])
  })

  it('treats a file that moved to another folder as new', () => {
    const [from, ...rest] = files.filter(({ district }) => district === 'folder0')
    const others = files.filter((file) => file !== from)
    const plan = next([...others, fileIn('folder3', 'moved.ts', from?.size)])
    expect(rest.length).toBeGreaterThan(0)
    expect(plan.plots.get('folder3/moved.ts')?.district).toBe('folder3')
    expect(moved(city, plan)).toEqual([])
  })

  it('moves only a file that no longer fits its place', () => {
    const small = files.filter(({ size }) => size === 4)
    let relocated = 0
    for (const file of small) {
      const plan = next(files.map((other) => (other === file ? { ...file, size: 12 } : other)))
      expect(plan.plots.get(file.key)?.size).toBe(12)
      const others = moved(city, plan).filter((key) => key !== file.key)
      // The rest moves only when its folder was full and went outside as a whole
      expect(others.every((key) => key.startsWith(`${file.district}/`))).toBe(true)
      if (moved(city, plan).length === 1) relocated++
      expectSound(plan)
    }
    expect(relocated).toBeGreaterThan(small.length / 2)
  })

  it('puts new folders outside the city, all on one ring', () => {
    let now = files
    let plan = city
    const outer = (p: CityPlan) => Math.max(...[...p.districts.values()].map((a) => a.outerRadius))
    const radii: number[] = []
    for (let i = 0; i < 20; i++) {
      now = [...now, fileIn(`new${i}`, 'a.ts')]
      plan = next(now, toPlacement(plan))
      radii.push(outer(plan))
      expect(plan.districts.get(`new${i}`)?.innerRadius).toBeGreaterThan(outer(city))
    }
    expect(new Set(radii).size).toBe(1)
    expect(moved(city, plan)).toEqual([])
    expectSound(plan)
  })

  it('moves only the folder that is full', () => {
    const many = Array.from({ length: 60 }, (_, i) => fileIn('folder0', `new${i}.ts`))
    const plan = next([...files, ...many])
    const outside = moved(city, plan)
    expect(outside).toHaveLength(16)
    expect(outside.every((key) => key.startsWith('folder0/'))).toBe(true)
    expectSound(plan)
  })

  it.each([0.1, 0.3])('never overlaps plots with %f new files', (share) => {
    const count = Math.round(files.length * share)
    const added = Array.from({ length: count }, (_, i) =>
      fileIn(FOLDERS[(i * 7) % FOLDERS.length] ?? '.', `new${i}.ts`, 4 + ((i * 5) % 9) * 2)
    )
    const plan = planFromMemory([...files, ...added], coupling, memory)
    // The center cannot go outside, so a full one means a new plan
    if (plan) expectSound(plan)
    const withoutTop = [...files, ...added.filter(({ district }) => district !== '.')]
    expectSound(next(withoutTop))
  })

  it('plans again when more than half of the files are new, or were removed', () => {
    const added = Array.from({ length: files.length + 1 }, (_, i) => fileIn('x', `${i}.ts`))
    expect(planFromMemory([...files, ...added], coupling, memory)).toBeNull()
    expect(planFromMemory(files.slice(0, files.length / 2 - 1), coupling, memory)).toBeNull()
    expect(planFromMemory([], coupling, memory)).toBeNull()
  })

  it('adds 250 files to a city of 5,000 in under a second', () => {
    const large = toPlots(pathsOf({ folders: 100, count: 50 }), 8)
    const before = toPlacement(planCity(large, new Map()))
    const added = Array.from({ length: 250 }, (_, i) => fileIn(`folder${i % 100}`, `new${i}.ts`))
    const start = performance.now()
    const plan = next([...large, ...added], before, new Map())
    expect(performance.now() - start).toBeLessThan(1000)
    expect(plan.plots.size).toBe(5250)
  })
})

describe('limits of a placement', () => {
  it('leave room for a city of 20,000 files', () => {
    const paths = pathsOf({ folders: 400, count: 50, rings: 6, top: 50 })
    const large = toPlacement(planCity(toPlots(paths, 16), new Map()))
    expect(large.plots.length).toBeGreaterThan(20_000)
    expect(parsePlacement(large)).not.toBeNull()
  })

  it.each([
    ['center', '.', 0],
    ['ring', 'src', 1],
  ])('keep the search for a free place short, on the largest %s', (_name, district, depth) => {
    const far = PLACEMENT_LIMITS.distance
    const file = (name: string, size: number): PlotInput => ({
      key: `${district}/${name}`,
      district,
      depth,
      size,
    })
    const grounds: Placement = {
      version: PLACEMENT_VERSION,
      plots: [[`${district}/old`, far / 2, 0, 8]],
      districts: [
        ['.', 0, 6.28, 0, far],
        ['src', 0, 6.28, 1, far],
      ],
      libraries: [],
    }
    expect(parsePlacement(grounds)).not.toBeNull()
    let tries = 0
    const hypot = vi.spyOn(Math, 'hypot').mockImplementation((...values) => {
      tries++
      return Math.sqrt(values.reduce((sum, value) => sum + value * value, 0))
    })
    // Larger than its ground, so that no place is ever free
    planFromMemory([file('old', 8), file('new', far * 3)], new Map(), grounds)
    hypot.mockRestore()
    expect(tries).toBeLessThan(2_000_000)
  })
})

describe('parsePlacement', () => {
  it('gives back the same placement after JSON', () => {
    const text = JSON.stringify(memory)
    expect(text).not.toContain('-0,')
    expect(parsePlacement(JSON.parse(text))).toEqual(memory)
  })

  it.each([
    undefined,
    null,
    'x',
    {},
    { ...memory, version: 0 },
    { ...memory, version: PLACEMENT_VERSION + 1 },
    { ...memory, plots: [['a', NaN, 0, 4]] },
    { ...memory, plots: [['a', 0, 0]] },
    { ...memory, plots: null },
    { ...memory, districts: [['.', 0, 6, 0, '16']] },
    { ...memory, districts: [] },
    { ...memory, plots: [['a', PLACEMENT_LIMITS.distance + 1, 0, 4]] },
    { ...memory, plots: [['a', 0, 0, -4]] },
    { ...memory, districts: [['.', 0, 6, 0, 1e9]] },
    { ...memory, districts: [['.', 0, 7, 0, 16]] },
    { ...memory, libraries: [['external:react', 0, -1e9]] },
  ])('rejects damaged data %#', (value) => {
    expect(parsePlacement(value)).toBeNull()
  })
})
