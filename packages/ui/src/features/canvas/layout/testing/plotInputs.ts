/**
 * Plots of generated repositories, for placement tests.
 */

import type { Coupling } from '../engines/couplingOrder'
import { plotsOverlap, type CityPlan, type PlotInput } from '../engines/districtPlacement'
import { depthOf, folderOf } from '../engines/layoutKeys'

/** A plot for each path. Sizes run through 4, 6, ... 20, as in a real city. */
export const toPlots = (paths: string[], size?: number): PlotInput[] =>
  paths.map((key, i) => ({
    key,
    district: folderOf(key),
    depth: depthOf(key),
    size: size ?? 4 + ((i * 7) % 9) * 2,
  }))

/** `count` files in each of `folders` folders, on rings 1 to `rings`, and `top` top-level files */
export function pathsOf({ folders = 1, count = 1, rings = 1, top = 0 }): string[] {
  const paths = Array.from({ length: top }, (_, i) => `top${i}.ts`)
  for (let f = 0; f < folders; f++) {
    const folder = [...Array.from({ length: f % rings }, () => 'src'), `folder${f}`].join('/')
    for (let i = 0; i < count; i++) paths.push(`${folder}/file${String(i).padStart(4, '0')}.ts`)
  }
  return paths
}

/** Couples file i with file i + step of the same folder */
export function coupleWithin(paths: string[], step: number): Coupling {
  const coupling = new Map<string, Map<string, number>>()
  const link = (a: string, b: string) =>
    coupling.set(a, (coupling.get(a) ?? new Map<string, number>()).set(b, 1))
  paths.forEach((path, i) => {
    const other = paths[i + step]
    if (!other || folderOf(other) !== folderOf(path)) return
    link(path, other)
    link(other, path)
  })
  return coupling
}

/** Repositories of very different shapes, by name */
export const REPOSITORIES: Record<string, PlotInput[]> = {
  'no files': [],
  'one top-level file': toPlots(['index.ts']),
  'one file in a folder': toPlots(['src/index.ts']),
  '150 top-level files': toPlots(pathsOf({ folders: 6, count: 7, top: 150 })),
  '12 folders on 3 rings': toPlots(pathsOf({ folders: 12, count: 17, rings: 3, top: 4 })),
  'one folder of 100': toPlots(pathsOf({ count: 100 })),
  'one folder of 2,000': toPlots(pathsOf({ count: 2000 })),
  '126 folders on one ring': toPlots(pathsOf({ folders: 126, count: 2 })),
  '400 folders on one ring': toPlots(pathsOf({ folders: 400, count: 2, top: 1 })),
  'only the largest plots': toPlots(pathsOf({ folders: 5, count: 9, rings: 2, top: 3 }), 20),
}

/** Pairs of plots that cover the same ground */
export function overlapsIn({ plots }: CityPlan): string[] {
  // Sorted by x, so each plot is only compared with those that can reach it
  const sorted = [...plots].sort(([, a], [, b]) => a.x - b.x)
  const largest = Math.max(0, ...sorted.map(([, { size }]) => size))
  const found: string[] = []
  sorted.forEach(([key, plot], i) => {
    for (let j = i + 1; j < sorted.length; j++) {
      const [other, next] = sorted[j] ?? [key, plot]
      if (next.x - plot.x > largest) break
      if (plotsOverlap(plot, next)) found.push(`${key} and ${other}`)
    }
  })
  return found
}

/** Plots that are not completely on the ground of their folder */
export function offGround({ plots, districts }: CityPlan): string[] {
  return [...plots].flatMap(([key, { x, z, size, district }]) => {
    const area = districts.get(district)
    if (!area) return [key]
    const half = size / 2
    const corners = [
      [x - half, z - half],
      [x + half, z - half],
      [x - half, z + half],
      [x + half, z + half],
    ] as const
    const isOn = corners.every(([cx, cz]) => {
      const radius = Math.hypot(cx, cz)
      if (radius < area.innerRadius || radius > area.outerRadius) return false
      const angle = (Math.atan2(cz, cx) + 2 * Math.PI) % (2 * Math.PI)
      return area.innerRadius === 0 || (angle >= area.arcStart && angle <= area.arcEnd)
    })
    return isOn ? [] : [key]
  })
}
