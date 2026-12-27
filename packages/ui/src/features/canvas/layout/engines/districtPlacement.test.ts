import { describe, expect, it } from 'vitest'
import {
  coupleWithin,
  offGround,
  overlapsIn,
  pathsOf,
  REPOSITORIES,
  toPlots,
} from '../testing/plotInputs'
import type { Coupling } from './couplingOrder'
import { cellOf, placeFolder, planCity, type CityPlan } from './districtPlacement'

const NONE: Coupling = new Map()
const ringFolders = ({ districts }: CityPlan) => [...districts].filter(([id]) => id !== '.')

describe('planCity', () => {
  describe.each(Object.entries(REPOSITORIES))('%s', (_name, files) => {
    const plan = planCity(files, NONE)

    it('gives every file a plot, and no two overlap', () => {
      expect(plan.plots.size).toBe(files.length)
      expect(overlapsIn(plan)).toEqual([])
    })

    it('puts every plot on the ground of its folder', () => {
      expect(offGround(plan)).toEqual([])
    })

    it('gives every folder its own part of the circle', () => {
      const areas = ringFolders(plan).map(([, area]) => area)
      for (const ring of new Set(areas.map((area) => area.innerRadius))) {
        const arcs = areas
          .filter((area) => area.innerRadius === ring)
          .sort((a, b) => a.arcStart - b.arcStart)
        arcs.forEach(({ arcStart, arcEnd }, i) => {
          expect(arcEnd).toBeGreaterThan(arcStart)
          expect(arcEnd).toBeLessThan(arcs[i + 1]?.arcStart ?? 2 * Math.PI)
        })
      }
    })
  })

  it('leaves a fifth of every arc free, at its end, and room for a plot of size 8', () => {
    const plan = planCity(REPOSITORIES['12 folders on 3 rings'] ?? [], NONE)
    for (const [id, area] of ringFolders(plan)) {
      const ends = [...plan.plots.values()]
        .filter(({ district }) => district === id)
        .map(({ x, z, size }) => {
          const angle = (Math.atan2(z, x) + 2 * Math.PI) % (2 * Math.PI)
          return angle + cellOf(size) / 2 / area.innerRadius
        })
      const free = area.arcEnd - Math.max(...ends)
      expect(free).toBeGreaterThanOrEqual(0.2 * (area.arcEnd - area.arcStart) - 0.01)
      expect(free * area.innerRadius).toBeGreaterThanOrEqual(cellOf(8) - 0.1)
    }
  })

  it('plans 5,000 files in 100 folders in under a second, within a radius of 2,500', () => {
    const paths = pathsOf({ folders: 100, count: 50 })
    const coupling = coupleWithin(paths, 8)
    const start = performance.now()
    const plan = planCity(toPlots(paths, 8), coupling)
    expect(performance.now() - start).toBeLessThan(1000)
    expect(Math.max(...ringFolders(plan).map(([, a]) => a.outerRadius))).toBeLessThan(2500)
  })

  it('puts coupled files closer together than without coupling', () => {
    const paths = pathsOf({ folders: 12, count: 17, rings: 3 })
    const coupling = coupleWithin(paths, 8)
    const meanDistance = ({ plots }: CityPlan) => {
      const distances = [...coupling].flatMap(([key, links]) =>
        [...links.keys()].map((other) => {
          const [a, b] = [plots.get(key), plots.get(other)]
          return a && b ? Math.hypot(a.x - b.x, a.z - b.z) : NaN
        })
      )
      return distances.reduce((sum, d) => sum + d, 0) / distances.length
    }
    const files = toPlots(paths, 8)
    const ratio = meanDistance(planCity(files, coupling)) / meanDistance(planCity(files, NONE))
    expect(ratio).toBeLessThanOrEqual(0.8)
  })

  it('gives the same plan for shuffled files', () => {
    const files = REPOSITORIES['12 folders on 3 rings'] ?? []
    const shuffled = files.flatMap((_, i) => files[(i * 5) % files.length] ?? [])
    expect(new Set(shuffled).size).toBe(files.length)
    expect(planCity(shuffled, NONE)).toEqual(planCity(files, NONE))
  })
})

describe('placeFolder', () => {
  it('takes only the arc it needs, starting where it is told', () => {
    const files = toPlots(pathsOf({ count: 9 }), 8)
    const { plots, area } = placeFolder(files, NONE, {
      arcStart: 1,
      innerRadius: 200,
      width: 20,
    })
    const plan = { plots, districts: new Map([['folder0', area]]) }
    expect(plots.size).toBe(9)
    expect(overlapsIn(plan)).toEqual([])
    expect(offGround(plan)).toEqual([])
    expect(area.arcStart).toBe(1)
    // One plot per column: a second cell of 12.7 does not fit in 20
    expect(area.arcEnd).toBeCloseTo(1 + (9 * cellOf(8) * 1.25) / 200)
  })
})
