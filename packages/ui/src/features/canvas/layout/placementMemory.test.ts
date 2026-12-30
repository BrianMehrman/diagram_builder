import { PLACEMENT_CASES, PLACEMENT_LIMITS } from '@diagram-builder/core'
import { describe, expect, it, vi } from 'vitest'
import { withDensity } from './engines/cityDensity'
import type { Coupling } from './engines/couplingOrder'
import {
  CENTER_PLOT_GAP,
  farthestCorner,
  planCity,
  round,
  type CityPlan,
  type PlacedPlot,
  type PlotInput,
} from './engines/districtPlacement'
import { compareKeys, isRootOverflow } from './engines/layoutKeys'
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

/** The place for a new file in the center, searched the slow way: every point of the grid */
describe('the place of a new file in the center', () => {
  interface Spot {
    key: string
    x: number
    z: number
    size: number
  }
  interface Case {
    radius: number
    old: Spot[]
    added: Array<{ key: string; size: number; links: string[] }>
  }
  const LIBRARY = 'lib/a.ts'

  /** Small seeded random numbers, so that a failure can be repeated */
  const random = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const SIZES = [4, 6, 8, 10, 12, 16, 20]

  const memoryOf = ({ radius, old }: Case): Placement => ({
    version: PLACEMENT_VERSION,
    plots: [
      ...old.map(({ key, x, z, size }): Placement['plots'][number] => [key, x, z, size]),
      [LIBRARY, radius + 30, 0, 4],
    ],
    districts: [
      ['.', 0, 2 * Math.PI, 0, radius],
      ['lib', 0, 1, radius + 10, radius + 60],
    ],
    libraries: [],
  })
  const inputsOf = ({ old, added }: Case): PlotInput[] => [
    ...old.map(({ key, size }) => ({ key, district: '.', depth: 0, size })),
    ...added.map(({ key, size }) => ({ key, district: '.', depth: 0, size })),
    { key: LIBRARY, district: 'lib', depth: 1, size: 4 },
  ]
  const couplingOf = ({ added }: Case): Coupling =>
    new Map(added.map(({ key, links }) => [key, new Map(links.map((link) => [link, 1]))]))

  /** What the search did before: the nearest free point of the whole grid, the first on a tie */
  function bySearchingEverything(example: Case): Map<string, PlacedPlot> | null {
    const { radius, old, added } = example
    const links = couplingOf(example)
    const placed = new Map<string, PlacedPlot>(
      old.map(({ key, x, z, size }) => [key, { x, z, size, district: '.' }])
    )
    placed.set(LIBRARY, { x: radius + 30, z: 0, size: 4, district: 'lib' })
    const fits = (plot: PlacedPlot) =>
      farthestCorner(plot) <= radius + 0.05 &&
      [...placed.values()].every(
        (other) =>
          other.district !== '.' ||
          Math.max(Math.abs(plot.x - other.x), Math.abs(plot.z - other.z)) >=
            (plot.size + other.size) / 2 + CENTER_PLOT_GAP - 0.05
      )
    for (const { key, size } of [...added].sort((a, b) => compareKeys(a.key, b.key))) {
      let [x0, z0, total] = [0, 0, 0]
      for (const [other] of links.get(key) ?? []) {
        const plot = placed.get(other)
        if (!plot) continue
        x0 += plot.x
        z0 += plot.z
        total++
      }
      const target = total > 0 ? { x: x0 / total, z: z0 / total } : { x: 0, z: 0 }
      const reach = Math.floor(radius)
      const step = Math.max(1, (2 * reach) / 500)
      let best: PlacedPlot | null = null
      let bestDistance = Infinity
      for (let x = -reach; x <= reach; x += step) {
        for (let z = -reach; z <= reach; z += step) {
          const distance = Math.hypot(x - target.x, z - target.z)
          if (distance >= bestDistance) continue
          const plot = { x: round(x), z: round(z), size, district: '.' }
          if (!fits(plot)) continue
          best = plot
          bestDistance = distance
        }
      }
      if (!best) return null
      placed.set(key, best)
    }
    return placed
  }

  /** Free points of a lattice with this much between the middles of plots of `size` */
  function lattice(radius: number, size: number, keep: (index: number) => boolean): Spot[] {
    const gap = size + CENTER_PLOT_GAP
    const spots: Spot[] = []
    let index = 0
    for (let x = -Math.floor(radius / gap) * gap; x <= radius; x += gap) {
      for (let z = -Math.floor(radius / gap) * gap; z <= radius; z += gap) {
        const spot = { key: `old${spots.length}.ts`, x, z, size }
        if (farthestCorner(spot) <= radius && keep(index++)) spots.push(spot)
      }
    }
    return spots
  }

  /** `count` files on random free points, as a city of earlier imports could have them */
  function scattered(radius: number, count: number, next: () => number): Spot[] {
    const spots: Spot[] = []
    for (let tries = 0; spots.length < count && tries < 2000; tries++) {
      const size = SIZES[Math.floor(next() * SIZES.length)] ?? 4
      const spot = {
        key: `old${spots.length}.ts`,
        x: round((next() * 2 - 1) * radius),
        z: round((next() * 2 - 1) * radius),
        size,
      }
      const isFree = spots.every(
        (o) =>
          Math.max(Math.abs(spot.x - o.x), Math.abs(spot.z - o.z)) >=
          (spot.size + o.size) / 2 + CENTER_PLOT_GAP
      )
      if (farthestCorner(spot) <= radius && isFree) spots.push(spot)
    }
    return spots
  }

  function build(radius: number, old: Spot[], count: number, next: () => number): Case {
    const names = [...old.map(({ key }) => key), LIBRARY]
    const added = Array.from({ length: count }, (_, i) => {
      // No link (the middle), a file in the center, one on its edge, or one outside the center
      const kind = Math.floor(next() * 4)
      const pick = () => names[Math.floor(next() * names.length)] ?? LIBRARY
      const links =
        kind === 0 ? [] : kind === 3 ? [LIBRARY] : [pick(), ...(kind === 2 ? [pick()] : [])]
      const size = SIZES[Math.floor(next() * SIZES.length)] ?? 4
      return { key: `new${String(i).padStart(2, '0')}.ts`, size, links }
    })
    return { radius, old, added }
  }

  const cases = (): Array<[string, Case]> => {
    const next = random(7)
    const list: Array<[string, Case]> = []
    for (const radius of [30, 40.5, 75.5, 120.2, 333.7, 800]) {
      const few = scattered(radius, radius > 200 ? 8 : 15, next)
      list.push([`radius ${radius}, partly full`, build(radius, few, 6, next)])
    }
    // On an empty center the nearest places tie, so the order decides
    const rim = (radius: number): Spot[] =>
      [0, 1, 2, 3, 4, 5].map((i) => ({
        key: `old${i}.ts`,
        x: round(Math.cos(i) * (radius - 4)),
        z: round(Math.sin(i) * (radius - 4)),
        size: 4,
      }))
    list.push(['empty, all in the middle', build(25, rim(25), 4, () => 0.99)])
    list.push(['empty, equal sizes', build(40, rim(40), 5, random(3))])
    // On the edge and outside: files to which only plots at the edge are linked
    const edge = [
      { key: 'old0.ts', x: 40, z: 0, size: 4 },
      { key: 'old1.ts', x: 0, z: -40, size: 4 },
      { key: 'old2.ts', x: 28, z: 28, size: 4 },
      { key: 'old3.ts', x: -40, z: 0, size: 4 },
      { key: 'old4.ts', x: 0, z: 40, size: 4 },
      { key: 'old5.ts', x: -28, z: -28, size: 4 },
      { key: 'old6.ts', x: 0, z: 0, size: 8 },
      { key: 'old7.ts', x: 10, z: 10, size: 8 },
    ]
    list.push(['links on the edge', build(40, edge, 8, random(11))])
    for (const [size, radius] of [
      [4, 60],
      [8, 60],
      [20, 90],
    ] as const) {
      const full = lattice(radius, size, () => true)
      list.push([`full of size ${size}`, build(radius, full, 3, random(size))])
      const gaps = lattice(radius, size, (i) => i % 17 !== 5)
      list.push([`nearly full of size ${size}`, build(radius, gaps, 5, random(size + 1))])
      const half = lattice(radius, size, (i) => i % 2 === 0)
      list.push([`half full of size ${size}`, build(radius, half, 8, random(size + 2))])
    }
    return list
  }

  it.each(cases())('is the same as searching the whole center: %s', (_name, example) => {
    const expected = bySearchingEverything(example)
    const plan = planFromMemory(inputsOf(example), couplingOf(example), memoryOf(example))
    if (!expected) {
      // No room in the center for every new file: since 14-13 the files without room go to an
      // extra district of the root, and nothing known moves (before, the city was planned again)
      expect(plan).not.toBeNull()
      const moves = example.old.filter(
        ({ key, x, z }) => plan?.plots.get(key)?.x !== x || plan?.plots.get(key)?.z !== z
      )
      expect(moves).toEqual([])
      const extra = example.added.filter(({ key }) => plan?.plots.get(key)?.district !== '.')
      expect(extra.length).toBeGreaterThan(0)
      expect(extra.every(({ key }) => isRootOverflow(plan?.plots.get(key)?.district ?? ''))).toBe(
        true
      )
      expect(overlapsIn(plan ?? { plots: new Map(), districts: new Map() })).toEqual([])
      return
    }
    expect(plan).not.toBeNull()
    const got = [...(plan?.plots ?? [])].map(([key, { x, z, size }]) => [key, x, z, size])
    const want = [...expected].map(([key, { x, z, size }]) => [key, x, z, size])
    expect(got.sort()).toEqual(want.sort())
  })

  it('has cases of every kind', () => {
    const results = cases().map(([, example]) => bySearchingEverything(example) === null)
    expect(results.filter(Boolean).length).toBeGreaterThanOrEqual(3)
    expect(results.filter((isNull) => !isNull).length).toBeGreaterThanOrEqual(8)
  })

  it.each([
    ['without links', false],
    ['linked to a file outside the center', true],
  ])(
    'looks at a small part of the center for a new file in a flat folder, %s',
    (_name, isLinked) => {
      const flat = toPlots(pathsOf({ top: 400 }), 8)
      const before = toPlacement(planCity(flat, new Map()))
      const added = Array.from({ length: 30 }, (_, i) => fileIn('.', `new${i}.ts`))
      // The one file of the only folder lies outside the center
      const links: Coupling = isLinked
        ? new Map(added.map(({ key }) => [key, new Map([['folder0/file0000.ts', 1]])]))
        : new Map()
      // Every distance and every test of a place takes at least one square root
      let work = 0
      const hypot = vi.spyOn(Math, 'hypot').mockImplementation((...values) => {
        work++
        return Math.sqrt(values.reduce((sum, value) => sum + value * value, 0))
      })
      try {
        expect(next([...flat, ...added], before, links).plots.size).toBe(flat.length + added.length)
      } finally {
        hypot.mockRestore()
      }
      expect(work).toBeLessThan(200_000)
    }
  )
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

  it.each(PLACEMENT_CASES)('gives the verdict of the shared check on $name', ({ value, valid }) => {
    expect(parsePlacement(value) !== null).toBe(valid)
  })
})
