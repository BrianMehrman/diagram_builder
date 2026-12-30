/**
 * Cities with large new root files stay sound (14-13)
 *
 * 300 seeded random cities with a small, full center, each planned, stored, and changed by 1 to 4
 * large new root files, and sometimes a new folder. Then the result is stored, read back and
 * changed again by more large root files. Nothing known may move, no plots may overlap, and
 * every city must be accepted as a stored placement.
 */

import { findPlacementProblem, PLACEMENT_LIMITS } from '@diagram-builder/core'
import { describe, expect, it } from 'vitest'
import { findStoreProblem } from '../layouts/city/placementLimits'
import {
  planCity,
  plotsOverlap,
  type CityPlan,
  type PlacedPlot,
  type PlotInput,
} from './engines/districtPlacement'
import { isRootOverflow } from './engines/layoutKeys'
import { parsePlacement, planFromMemory, toPlacement } from './placementMemory'
import { seededRandom } from './seededRandom'
import { overlapsIn } from './testing/plotInputs'

const CITIES = 300

const file = (key: string, district: string, size: number): PlotInput => ({
  key,
  district,
  depth: district === '.' ? 0 : district.split('/').length,
  size,
})

/** Why this city is not sound, or null */
function problemOf(plan: CityPlan): string | null {
  const all: PlacedPlot[] = [...plan.plots.values()]
  const sorted = [...all].sort((a, b) => a.x - b.x)
  for (const [i, a] of sorted.entries()) {
    for (const b of sorted.slice(i + 1)) {
      if (b.x - a.x > 20) break
      if (plotsOverlap(a, b)) return 'plots overlap'
    }
  }
  if (overlapsIn(plan).length > 0) return 'plots overlap'
  for (const [id, area] of plan.districts) {
    if (area.arcEnd > 2 * Math.PI) return `district ${id} ends after the full circle`
    if (area.outerRadius > PLACEMENT_LIMITS.distance) return `district ${id} is too far out`
  }
  for (const plot of all) {
    if (!plan.districts.has(plot.district)) return `a plot stands in ${plot.district}, no district`
  }
  const sent = JSON.parse(JSON.stringify(toPlacement(plan))) as unknown
  if (parsePlacement(sent) === null) return JSON.stringify(findPlacementProblem(sent))
  return findStoreProblem(toPlacement(plan))
}

const movedKeys = (before: CityPlan, after: CityPlan) =>
  [...before.plots].flatMap(([key, { x, z }]) => {
    const now = after.plots.get(key)
    return now && now.x === x && now.z === z ? [] : [key]
  })

/** How often the cities had one, and more than one, extra district */
const seen = { one: 0, several: 0 }

function run(seed: number): string | null {
  const random = seededRandom(`overflow-${seed}`)
  const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1))
  const files = Array.from({ length: between(2, 8) }, (_, i) =>
    file(`r${i}.ts`, '.', 4 + between(0, 3) * 2)
  )
  for (let f = 0, n = between(1, 6); f < n; f++) {
    const folder = f % 3 === 0 ? `a/folder${f}` : `folder${f}`
    for (let i = 0, c = between(1, 12); i < c; i++) {
      files.push(file(`${folder}/f${i}.ts`, folder, 4 + between(0, 8) * 2))
    }
  }
  let plan = planCity(files, new Map())
  let now = files
  // Three imports in a row: large root files (and sometimes a new folder) are added each time
  for (let step = 0; step < 3; step++) {
    const added = Array.from({ length: between(1, 4) }, (_, i) =>
      file(`big${step}_${i}.ts`, '.', between(0, 1) ? 20 : 8 + between(0, 6) * 2)
    )
    if (random() < 0.4) {
      for (let i = 0, c = between(1, 30); i < c; i++) {
        added.push(file(`fresh${step}/n${i}.ts`, `fresh${step}`, 4 + between(0, 8) * 2))
      }
    }
    // Some of the old root files grow
    const grown = now.map((f) =>
      f.district === '.' && random() < 0.15 ? { ...f, size: Math.min(20, f.size + 6) } : f
    )
    // With less than half in common it is another city
    const next = [...grown, ...added.slice(0, grown.length - 1)]
    const stored = parsePlacement(JSON.parse(JSON.stringify(toPlacement(plan))))
    const after = stored && planFromMemory(next, new Map(), stored)
    if (!after) return `step ${step}: planned again from nothing`
    const grownKeys = new Set(grown.filter((f, i) => f.size !== now[i]?.size).map((f) => f.key))
    const others = movedKeys(plan, after).filter((key) => !grownKeys.has(key))
    // A grown file may take another place; a folder that is full goes outside as a whole
    const wholeFolder = (key: string) => /^(a\/)?folder\d+\//.test(key)
    const unexpected = others.filter((key) => !wholeFolder(key))
    if (unexpected.length > 0) return `step ${step}: moved ${unexpected.join(', ')}`
    const problem = problemOf(after)
    if (problem) return `step ${step}: ${problem}`
    // Read back as it is stored: the same city again, nothing moves
    const stored2 = parsePlacement(JSON.parse(JSON.stringify(toPlacement(after))))
    const again = stored2 && planFromMemory(next, new Map(), stored2)
    if (!again || movedKeys(after, again).length > 0) return `step ${step}: not stable`
    const extra = [...after.districts.keys()].filter(isRootOverflow).length
    if (extra === 1) seen.one++
    if (extra > 1) seen.several++
    plan = after
    now = next
  }
  return null
}

describe(`${CITIES} random small cities with large new root files`, () => {
  it('stay sound, stable, and keep known files in place', () => {
    const failing = Array.from({ length: CITIES }, (_, seed) => [seed, run(seed)] as const).filter(
      ([, problem]) => problem !== null
    )
    expect(failing.slice(0, 10).map(([seed, problem]) => `${seed}: ${problem}`)).toEqual([])
    // The cities are checked in this test, so a slow machine gets time
  }, 30_000)

  it('reach one and several extra districts, so that both are tested', () => {
    expect(seen.one).toBeGreaterThan(100)
    expect(seen.several).toBeGreaterThan(20)
  })

  it('put a large file in an extra district when the center is full', () => {
    const base = Array.from({ length: 4 }, (_, i) => file(`r${i}.ts`, '.', 6))
    const city = [...base, file('x/a.ts', 'x', 8)]
    const plan = planFromMemory(
      [...city, file('big.ts', '.', 20)],
      new Map(),
      toPlacement(planCity(city, new Map()))
    )
    expect(plan?.plots.get('big.ts')?.district).toBe('.//overflow')
  })
})
