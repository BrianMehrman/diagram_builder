/**
 * Every city that is planned and then changed can be stored (14-14).
 *
 * 2,000 seeded random cities, each planned, stored, and changed by 1 to 3 new folders. The
 * result must be accepted by `parsePlacement`, and by the limits of the API. The UI cannot import
 * the API package, so those are checked with the shared check of `@diagram-builder/core` (the one
 * `placementSchema` calls) and `findStoreProblem`, which repeats its row limit. No folder may end
 * after the full circle. A failure lists its seeds, so it can be run again with one.
 */

import { findPlacementProblem, isValidPlacement, PLACEMENT_LIMITS } from '@diagram-builder/core'
import { describe, expect, it } from 'vitest'
import type { Coupling } from './engines/couplingOrder'
import { planCity, type CityPlan, type PlotInput } from './engines/districtPlacement'
import { findStoreProblem } from '../layouts/city/placementLimits'
import { parsePlacement, planFromMemory, toPlacement } from './placementMemory'
import { seededRandom } from './seededRandom'

const CITIES = 2000

interface Case {
  seed: number
  before: CityPlan
  after: CityPlan | null
  stored: unknown
}

/** A random folder: `count` files of varied sizes, coupled with random others of the same folder */
function folderFiles(random: () => number, folder: string, count: number): PlotInput[] {
  const depth = folder === '.' ? 0 : folder.split('/').length
  return Array.from({ length: count }, (_, i) => ({
    key: folder === '.' ? `f${i}.ts` : `${folder}/f${String(i).padStart(3, '0')}.ts`,
    district: folder,
    depth,
    size: 4 + Math.floor(random() * 9) * 2,
  }))
}

function randomCoupling(random: () => number, files: PlotInput[]): Coupling {
  const coupling = new Map<string, Map<string, number>>()
  const link = (a: string, b: string, weight: number) => {
    coupling.set(a, (coupling.get(a) ?? new Map<string, number>()).set(b, weight))
    coupling.set(b, (coupling.get(b) ?? new Map<string, number>()).set(a, weight))
  }
  for (const file of files) {
    for (let n = Math.floor(random() * 4); n > 0; n--) {
      // Mostly within the folder, sometimes across folders
      const pool =
        random() < 0.8 ? files.filter((other) => other.district === file.district) : files
      const other = pool[Math.floor(random() * pool.length)]
      if (other && other.key !== file.key) link(file.key, other.key, 1 + Math.floor(random() * 5))
    }
  }
  return coupling
}

function buildCase(seed: number): Case {
  const random = seededRandom(`limits-${seed}`)
  const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1))
  const files = folderFiles(random, '.', between(0, 20))
  for (let f = 0, n = between(2, 14); f < n; f++) {
    const parents = Array.from({ length: between(0, 2) }, (_, i) => `d${i}`)
    files.push(...folderFiles(random, [...parents, `folder${f}`].join('/'), between(1, 60)))
  }
  const coupling = randomCoupling(random, files)
  const before = planCity(files, coupling)
  const stored = toPlacement(before)

  // 1 to 3 new folders, some large, with files of varied sizes, coupled to each other and to old files
  const added: PlotInput[] = []
  for (let f = 0, n = between(1, 3); f < n; f++) {
    const parents = Array.from({ length: between(0, 2) }, (_, i) => `d${i}`)
    // At most as many new files as old ones: with fewer in common it is another city
    const room = files.length - added.length
    if (room < 1) break
    const count = Math.min(room, random() < 0.4 ? between(40, 200) : between(1, 40))
    added.push(...folderFiles(random, [...parents, `new${f}`].join('/'), count))
  }
  const now = [...files, ...added]
  const after = planFromMemory(now, randomCoupling(random, now), stored)
  return { seed, before, after, stored }
}

/** What the API would refuse: the shared limits, and the row and byte limits mirrored here */
function problemOf(plan: CityPlan): string | null {
  const placement = toPlacement(plan)
  const sent = JSON.parse(JSON.stringify(placement)) as unknown
  if (parsePlacement(sent) === null)
    return `parsePlacement refuses it: ${JSON.stringify(findPlacementProblem(sent))}`
  if (!isValidPlacement(sent)) return 'the shared placement check refuses it'
  const tooLarge = findStoreProblem(placement)
  if (tooLarge) return `too large to store: ${tooLarge}`
  for (const [id, area] of plan.districts) {
    if (area.arcEnd > 2 * Math.PI) return `district ${id} ends after the full circle`
  }
  return null
}

describe(`${CITIES} random cities, planned and then changed`, () => {
  const cases = Array.from({ length: CITIES }, (_, seed) => buildCase(seed))

  it('are all planned from memory', () => {
    const lost = cases.filter(({ after }) => !after).map(({ seed }) => seed)
    expect(lost, `planned again from nothing, seeds: ${lost.join(', ')}`).toEqual([])
  })

  it('can all be stored: the app and the API accept every one', () => {
    const failing = cases.flatMap(({ seed, after }) => {
      const problem = after && problemOf(after)
      return problem ? [`${seed} (${problem})`] : []
    })
    expect(failing, `${failing.length} of ${CITIES} fail, seeds: ${failing.join(', ')}`).toEqual([])
  })

  it('end no district after the full circle', () => {
    const failing = cases.flatMap(({ seed, after }) =>
      [...(after?.districts.values() ?? [])].some((area) => area.arcEnd > 2 * Math.PI) ? [seed] : []
    )
    expect(failing, `seeds: ${failing.join(', ')}`).toEqual([])
  })

  it('read back equal to what was stored', () => {
    for (const { after } of cases) {
      if (!after) continue
      const placement = toPlacement(after)
      expect(parsePlacement(JSON.parse(JSON.stringify(placement)))).toEqual(placement)
    }
  })

  it('stay within the distance limit', () => {
    const far = cases.flatMap(({ seed, after }) =>
      [...(after?.districts.values() ?? [])].some(
        (area) => area.outerRadius > PLACEMENT_LIMITS.distance
      )
        ? [seed]
        : []
    )
    expect(far, `seeds: ${far.join(', ')}`).toEqual([])
  })
})
