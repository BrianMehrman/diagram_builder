/**
 * City density
 *
 * Makes a planned city wider or tighter, for the density slider. Plots keep their size and never
 * overlap.
 *
 * - From 1 up, all distances grow.
 * - Below 1, the city gives up its spare room. The rings move in, and the columns of each folder
 *   spread over its whole arc to make up for it. On the inner edge of the ring they stay as far
 *   apart as they were, so what `planCity` guarantees still holds, at every step of the slider.
 */

import { TOP_FOLDER } from './layoutKeys'
import {
  cellOf,
  farthestCorner,
  RING_GAP,
  type CityPlan,
  type DistrictArea,
  type PlacedPlot,
} from './districtPlacement'

/** All spare room is gone here; lower values change nothing */
export const MIN_DENSITY = 0.2
/** Ground around the outermost plots of a ring in the tightest city */
const EDGE = 0.5

interface Ring {
  innerRadius: number
  outerRadius: number
}

const mix = (from: number, to: number, part: number) => from + (to - from) * part

/** Angle from the start of the arc, from 0 up to a full circle */
export function angleIn({ arcStart }: DistrictArea, { x, z }: PlacedPlot): number {
  const angle = Math.atan2(z, x) - arcStart
  // Rounding can put a plot just before the start of its arc
  return angle < -1e-3 ? angle + 2 * Math.PI : angle
}

/** The tightest version of each ring, by the inner radius it has in the plan */
function tightestRings(plan: CityPlan): Map<number, Ring> {
  const plotsOf = new Map<string, PlacedPlot[]>()
  for (const plot of plan.plots.values()) {
    const plots = plotsOf.get(plot.district)
    if (plots) plots.push(plot)
    else plotsOf.set(plot.district, [plot])
  }

  const rings = new Map<number, Array<[string, DistrictArea]>>()
  for (const [id, area] of plan.districts) {
    if (id === TOP_FOLDER) continue
    rings.set(area.innerRadius, [...(rings.get(area.innerRadius) ?? []), [id, area]])
  }

  const tightest = new Map<number, Ring>()
  let edge =
    (plotsOf.get(TOP_FOLDER) ?? []).reduce((r, plot) => Math.max(r, farthestCorner(plot)), 0) + EDGE
  for (const [inner, folders] of [...rings].sort(([a], [b]) => a - b)) {
    let innerRadius = edge + RING_GAP
    let depth = 0
    for (const [id, area] of folders) {
      let used = 0
      for (const plot of plotsOf.get(id) ?? []) {
        const half = cellOf(plot.size) / 2
        used = Math.max(used, angleIn(area, plot) + half / inner)
        depth = Math.max(depth, Math.hypot(plot.x, plot.z) + half - inner)
        // On a smaller circle, two plots of this size side by side would touch again
        innerRadius = Math.max(innerRadius, half)
      }
      innerRadius = Math.max(innerRadius, (inner * used) / (area.arcEnd - area.arcStart))
    }
    innerRadius = Math.min(innerRadius, inner)
    tightest.set(inner, { innerRadius, outerRadius: innerRadius + depth + EDGE })
    edge = innerRadius + depth + EDGE
  }
  return tightest
}

export function withDensity(plan: CityPlan, density: number): CityPlan {
  if (density === 1) return plan

  if (density > 1) {
    const scale = (area: DistrictArea): DistrictArea => ({
      ...area,
      innerRadius: area.innerRadius * density,
      outerRadius: area.outerRadius * density,
    })
    return {
      plots: new Map(
        [...plan.plots].map(([key, p]) => [key, { ...p, x: p.x * density, z: p.z * density }])
      ),
      districts: new Map([...plan.districts].map(([id, area]) => [id, scale(area)])),
    }
  }

  // 0 is the plan itself, 1 the tightest city
  const part = Math.min(1, (1 - density) / (1 - MIN_DENSITY))
  const tightest = tightestRings(plan)
  const centerPlots = [...plan.plots.values()].filter(({ district }) => district === TOP_FOLDER)
  const tightCenter = centerPlots.reduce((r, plot) => Math.max(r, farthestCorner(plot)), 0) + EDGE

  const districts = new Map(
    [...plan.districts].map(([id, area]): [string, DistrictArea] => {
      const ring =
        id === TOP_FOLDER
          ? { innerRadius: 0, outerRadius: tightCenter }
          : (tightest.get(area.innerRadius) ?? area)
      return [
        id,
        {
          ...area,
          innerRadius: mix(area.innerRadius, ring.innerRadius, part),
          outerRadius: mix(area.outerRadius, ring.outerRadius, part),
        },
      ]
    })
  )
  const plots = new Map(
    [...plan.plots].map(([key, plot]): [string, PlacedPlot] => {
      const before = plan.districts.get(plot.district)
      const after = districts.get(plot.district)
      if (plot.district === TOP_FOLDER || !before || !after) return [key, plot]
      const spread = before.innerRadius / after.innerRadius
      const angle = before.arcStart + angleIn(before, plot) * spread
      const radius = Math.hypot(plot.x, plot.z) - before.innerRadius + after.innerRadius
      return [key, { ...plot, x: Math.cos(angle) * radius, z: Math.sin(angle) * radius }]
    })
  )
  return { plots, districts }
}
