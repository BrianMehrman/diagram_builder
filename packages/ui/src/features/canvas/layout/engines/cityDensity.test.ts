import { describe, expect, it } from 'vitest'
import { offGround, overlapsIn, REPOSITORIES } from '../testing/plotInputs'
import { MIN_DENSITY, withDensity } from './cityDensity'
import { planCity, type CityPlan } from './districtPlacement'

const radiusOf = ({ districts }: CityPlan) =>
  Math.max(...[...districts.values()].map((area) => area.outerRadius))

describe('withDensity', () => {
  describe.each(Object.entries(REPOSITORIES))('%s', (_name, files) => {
    const plan = planCity(files, new Map())
    // Every step of the slider up to 1, and some above
    const densities = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 2, 5]
    const cities = densities.map((density) => withDensity(plan, density))

    it('never overlaps plots, and keeps them on the ground of their folder', () => {
      cities.forEach((city, i) => {
        expect(overlapsIn(city), `overlaps at ${densities[i]}`).toEqual([])
        expect(offGround(city), `off its ground at ${densities[i]}`).toEqual([])
      })
    })

    it('gets wider with every step', () => {
      const radii = cities.map(radiusOf)
      radii.slice(1).forEach((radius, i) => expect(radius).toBeGreaterThan(radii[i] ?? 0))
    })

    it('keeps the size of every plot, and the rings apart', () => {
      for (const city of cities) {
        for (const [key, { size }] of plan.plots) expect(city.plots.get(key)?.size).toBe(size)
        const rings = [...new Map([...city.districts.values()].map((a) => [a.innerRadius, a]))]
          .map(([, area]) => area)
          .sort((a, b) => a.innerRadius - b.innerRadius)
        rings
          .slice(1)
          .forEach((ring, i) =>
            expect(ring.innerRadius).toBeGreaterThan(rings[i]?.outerRadius ?? Infinity)
          )
      }
    })
  })

  // Most of the ground is plots, which keep their size: real repositories get 9-14% narrower
  it('gives up the spare room at the lowest density', () => {
    const plan = planCity(REPOSITORIES['12 folders on 3 rings'] ?? [], new Map())
    expect(radiusOf(withDensity(plan, MIN_DENSITY))).toBeLessThan(0.93 * radiusOf(plan))
  })
})
