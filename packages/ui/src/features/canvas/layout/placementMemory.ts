/**
 * Placement memory
 *
 * The stored form of a city, and a new city built from it: after a new import of a repository,
 * every file that is still there keeps its place.
 */

import { PLACEMENT_LIMITS, PLACEMENT_VERSION } from '@diagram-builder/core'
import { angleIn } from './engines/cityDensity'
import type { Coupling } from './engines/couplingOrder'
import {
  CENTER_PLOT_GAP,
  cellOf,
  farthestCorner,
  fitRing,
  MAX_FOLDER_GAP,
  placeFolder,
  RING_GAP,
  round,
  type CityPlan,
  type DistrictArea,
  type PlacedPlot,
  type PlotInput,
} from './engines/districtPlacement'
import type { LibrarySpot } from './engines/externalZones'
import { compareKeys, TOP_FOLDER } from './engines/layoutKeys'

export { PLACEMENT_VERSION }

export interface Placement {
  version: number
  /** [relative path, x, z, size] */
  plots: Array<[string, number, number, number]>
  /** [folder, arcStart, arcEnd, innerRadius, outerRadius] */
  districts: Array<[string, number, number, number, number]>
  /** [relative id, x, z] of the external libraries */
  libraries: Array<[string, number, number]>
}

/** The remembered city of a repository */
export interface CityPlacement {
  repositoryId: string
  /** What to build the city from; null for a first import */
  memory: Placement | null
  /** False when `memory` is of an earlier import, or there is none: then the city is saved */
  isOwn: boolean
}

/** Below this share of files in common it is another city */
const MIN_COMMON_SHARE = 0.5
/** Distance between the places that are tried for a new file */
const STEP = 1
/** On very large ground they are farther apart: about this many along and across, at most */
const MAX_STEPS = 500
const stepFor = (width: number, depth: number) =>
  Math.max(STEP, Math.sqrt(width * depth) / MAX_STEPS)
/** Stored positions are rounded, so neighbors can be this much closer than planned */
const TOLERANCE = 0.05
/** No two cells of the largest size reach farther than this */
const GRID = 30

export function toPlacement(
  { plots, districts }: CityPlan,
  libraries: ReadonlyMap<string, LibrarySpot> = new Map()
): Placement {
  return {
    version: PLACEMENT_VERSION,
    plots: [...plots].map(([key, { x, z, size }]) => [key, x, z, size]),
    districts: [...districts].map(([id, a]) => [
      id,
      a.arcStart,
      a.arcEnd,
      a.innerRadius,
      a.outerRadius,
    ]),
    libraries: [...libraries].map(([id, { x, z }]) => [id, x, z]),
  }
}

type Range = readonly [min: number, max: number]
const { distance, angle } = PLACEMENT_LIMITS
const COORDINATE: Range = [-distance, distance]
const LENGTH: Range = [0, distance]
const SIZE: Range = [Number.MIN_VALUE, distance]
const ARC: Range = [0, angle]

/** True for a list of [name, number, ...] with a number in each of these ranges */
const isRowList = (value: unknown, ranges: Range[]): boolean =>
  Array.isArray(value) &&
  value.every(
    (row: unknown) =>
      Array.isArray(row) &&
      row.length === ranges.length + 1 &&
      typeof row[0] === 'string' &&
      ranges.every(([min, max], i) => {
        const number: unknown = row[i + 1]
        return typeof number === 'number' && number >= min && number <= max
      })
  )

/** Null for anything that is not a valid placement of this version */
export function parsePlacement(value: unknown): Placement | null {
  if (typeof value !== 'object' || value === null) return null
  const { version, plots, districts, libraries } = value as Partial<
    Record<keyof Placement, unknown>
  >
  if (
    version !== PLACEMENT_VERSION ||
    !isRowList(plots, [COORDINATE, COORDINATE, SIZE]) ||
    !isRowList(districts, [ARC, ARC, LENGTH, LENGTH]) ||
    !isRowList(libraries, [COORDINATE, COORDINATE])
  )
    return null
  const placement = value as Placement
  // Without the center there is no city to continue
  return placement.districts.some(([id]) => id === TOP_FOLDER) ? placement : null
}

/** The plots on one ground, and whether there is room for another */
class Ground {
  readonly plots = new Map<string, PlacedPlot>()
  private readonly grid = new Map<string, PlacedPlot[]>()

  constructor(
    private readonly id: string,
    private readonly area: DistrictArea
  ) {}

  private get isCenter() {
    return this.id === TOP_FOLDER
  }

  add(key: string, plot: PlacedPlot) {
    this.plots.set(key, plot)
    const cell = `${Math.floor(plot.x / GRID)},${Math.floor(plot.z / GRID)}`
    this.grid.set(cell, [...(this.grid.get(cell) ?? []), plot])
  }

  /**
   * True when the plot is far enough from all others. In a ring that is the distance between
   * their cells, also when they would not overlap closer by: `withDensity` relies on it.
   */
  private isFree(plot: PlacedPlot): boolean {
    const [column, row] = [Math.floor(plot.x / GRID), Math.floor(plot.z / GRID)]
    for (let i = column - 1; i <= column + 1; i++) {
      for (let j = row - 1; j <= row + 1; j++) {
        for (const other of this.grid.get(`${i},${j}`) ?? []) {
          const [dx, dz] = [Math.abs(plot.x - other.x), Math.abs(plot.z - other.z)]
          const distance = this.isCenter ? Math.max(dx, dz) : Math.hypot(dx, dz)
          const needed = this.isCenter
            ? (plot.size + other.size) / 2 + CENTER_PLOT_GAP
            : (cellOf(plot.size) + cellOf(other.size)) / 2
          if (distance < needed - TOLERANCE) return false
        }
      }
    }
    return true
  }

  private isInside(plot: PlacedPlot): boolean {
    const { area } = this
    if (this.isCenter) return farthestCorner(plot) <= area.outerRadius + TOLERANCE
    const half = cellOf(plot.size) / 2 - TOLERANCE
    const radius = Math.hypot(plot.x, plot.z)
    const angle = angleIn(area, plot)
    const margin = half / area.innerRadius
    return (
      radius - half >= area.innerRadius &&
      radius + half <= area.outerRadius &&
      angle >= margin &&
      angle <= area.arcEnd - area.arcStart - margin
    )
  }

  fits(plot: PlacedPlot): boolean {
    return this.isInside(plot) && this.isFree(plot)
  }

  /** The free place nearest to `target`, or to the middle of the ground. Null when it is full. */
  findPlace(size: number, target: { x: number; z: number } | null): PlacedPlot | null {
    const plotAt = (x: number, z: number): PlacedPlot => ({
      x: round(x),
      z: round(z),
      size,
      district: this.id,
    })
    return this.isCenter
      ? this.findInCenter(plotAt, target ?? { x: 0, z: 0 })
      : this.findInRing(plotAt, size, target)
  }

  private findInCenter(
    plotAt: (x: number, z: number) => PlacedPlot,
    target: { x: number; z: number }
  ): PlacedPlot | null {
    const reach = Math.floor(this.area.outerRadius)
    const step = stepFor(2 * reach, 2 * reach)
    let best: PlacedPlot | null = null
    let bestDistance = Infinity
    for (let x = -reach; x <= reach; x += step) {
      for (let z = -reach; z <= reach; z += step) {
        const distance = Math.hypot(x - target.x, z - target.z)
        if (distance >= bestDistance) continue
        const plot = plotAt(x, z)
        if (!this.fits(plot)) continue
        best = plot
        bestDistance = distance
      }
    }
    return best
  }

  private findInRing(
    plotAt: (x: number, z: number) => PlacedPlot,
    size: number,
    target: { x: number; z: number } | null
  ): PlacedPlot | null {
    const { arcStart, arcEnd, innerRadius, outerRadius } = this.area
    const half = cellOf(size) / 2
    const [near, far] = [innerRadius + half, outerRadius - half]
    const first = arcStart + half / innerRadius
    const last = arcEnd - half / innerRadius
    if (near > far + TOLERANCE || first > last + TOLERANCE / innerRadius) return null

    const middle = (arcStart + arcEnd) / 2
    const goalRadius = target ? Math.hypot(target.x, target.z) : (innerRadius + outerRadius) / 2
    // The angle of the target closest to the middle of the arc, so that clamping picks the near end
    const turn = target ? Math.atan2(target.z, target.x) - middle : 0
    const goalAngle = middle + Math.atan2(Math.sin(turn), Math.cos(turn))
    const goal = { x: Math.cos(goalAngle) * goalRadius, z: Math.sin(goalAngle) * goalRadius }
    const start = Math.min(Math.max(goalAngle, first), last)

    const step = stepFor(outerRadius - innerRadius, (arcEnd - arcStart) * outerRadius)
    const radii: number[] = [Math.max(near, far)]
    for (let radius = near; radius < far; radius += step) radii.push(radius)
    radii.sort((a, b) => Math.abs(a - goalRadius) - Math.abs(b - goalRadius) || a - b)

    let best: PlacedPlot | null = null
    let bestDistance = Infinity
    for (const radius of radii) {
      // No place on this circle, or on those after it, can be nearer
      if (Math.abs(radius - goalRadius) >= bestDistance) break
      // Outwards from the start in both directions, up to and including both ends of the arc
      for (const direction of [1, -1]) {
        const end = direction > 0 ? last : first
        const steps = Math.ceil((Math.abs(end - start) * radius) / step)
        for (let i = 0; i <= steps; i++) {
          const angle = i === steps ? end : start + (direction * i * step) / radius
          const plot = plotAt(Math.cos(angle) * radius, Math.sin(angle) * radius)
          const distance = Math.hypot(plot.x - goal.x, plot.z - goal.z)
          if (distance >= bestDistance) {
            // Farther along it only gets farther, up to half a circle
            if (Math.abs(angle - goalAngle) < Math.PI) break
            continue
          }
          if (!this.fits(plot)) continue
          best = plot
          bestDistance = distance
          break
        }
      }
    }
    return best
  }
}

/**
 * The remembered city with the changes in it. Null when it has to be planned again.
 *
 * - A file that is still there keeps its place; a removed file leaves a gap.
 * - A new file goes to a free place in its folder, close to the files it is coupled to. So does
 *   a file that has outgrown its place.
 * - A folder that is new, or too full for its new files, goes outside the city.
 */
export function planFromMemory(
  files: PlotInput[],
  coupling: Coupling,
  memory: Placement
): CityPlan | null {
  const remembered = new Map(memory.plots.map(([key, x, z]) => [key, { x, z }]))
  const known = files.filter(({ key }) => remembered.has(key)).length
  if (known === 0 || known < Math.max(files.length, remembered.size) * MIN_COMMON_SHARE) return null

  const areas = new Map(
    memory.districts.map(([id, arcStart, arcEnd, innerRadius, outerRadius]) => [
      id,
      { arcStart, arcEnd, innerRadius, outerRadius },
    ])
  )
  const oldSizes = new Map(memory.plots.map(([key, , , size]) => [key, size]))
  const center = areas.get(TOP_FOLDER)
  if (!center) return null

  const folders = new Map<string, PlotInput[]>()
  for (const file of [...files].sort((a, b) => compareKeys(a.key, b.key))) {
    const members = folders.get(file.district)
    if (members) members.push(file)
    else folders.set(file.district, [file])
  }
  const ordered = [...folders].sort(([a], [b]) => compareKeys(a, b))

  // First all files that stay, so that new ones can go close to them, whatever their folder
  const grounds = new Map<string, Ground>()
  const waiting = new Map<string, PlotInput[]>()
  const placed = new Map<string, PlacedPlot>()
  for (const [id, members] of ordered) {
    const area = areas.get(id)
    if (!area) continue
    const ground = new Ground(id, area)
    grounds.set(id, ground)
    const keep = (file: PlotInput, mustFit: boolean) => {
      const at = remembered.get(file.key)
      const plot = at && { ...at, size: file.size, district: id }
      if (!plot || (mustFit && !ground.fits(plot))) {
        waiting.set(id, [...(waiting.get(id) ?? []), file])
        return
      }
      ground.add(file.key, plot)
      placed.set(file.key, plot)
    }
    const hasGrown = ({ key, size }: PlotInput) => size > (oldSizes.get(key) ?? size)
    for (const file of members) if (!hasGrown(file)) keep(file, false)
    for (const file of members) if (hasGrown(file)) keep(file, true)
  }

  /** The middle of the files this one is coupled to */
  const targetOf = ({ key }: PlotInput) => {
    let [x, z, total] = [0, 0, 0]
    for (const [other, weight] of coupling.get(key) ?? []) {
      const plot = placed.get(other)
      if (!plot) continue
      x += plot.x * weight
      z += plot.z * weight
      total += weight
    }
    return total > 0 ? { x: x / total, z: z / total } : null
  }

  const districts = new Map<string, DistrictArea>([[TOP_FOLDER, center]])
  const outside: PlotInput[][] = []
  for (const [id, members] of ordered) {
    const ground = grounds.get(id)
    const area = areas.get(id)
    let hasRoom = ground !== undefined
    for (const file of (hasRoom && waiting.get(id)) || []) {
      const plot = ground?.findPlace(file.size, targetOf(file))
      if (!plot) {
        hasRoom = false
        break
      }
      ground?.add(file.key, plot)
      placed.set(file.key, plot)
    }
    if (hasRoom && area) {
      districts.set(id, area)
    } else {
      // The center cannot go outside
      if (id === TOP_FOLDER) return null
      for (const { key } of members) placed.delete(key)
      outside.push(members)
    }
  }

  for (const members of outside) {
    const { ring, arcStart } = ringFor(members, districts)
    const { plots, area } = placeFolder(members, coupling, { ...ring, arcStart })
    districts.set(members[0]?.district ?? '', area)
    for (const [key, plot] of plots) placed.set(key, plot)
  }
  return { plots: placed, districts }
}

/** Where a new folder goes: behind the last folder of the outermost ring, or on a new ring */
function ringFor(files: PlotInput[], districts: Map<string, DistrictArea>) {
  const areas = [...districts].filter(([id]) => id !== TOP_FOLDER).map(([, area]) => area)
  const innerRadius = Math.max(0, ...areas.map((area) => area.innerRadius))
  const outermost = areas.filter((area) => area.innerRadius === innerRadius)
  const last = outermost.reduce<DistrictArea | null>(
    (a, b) => (a && a.arcEnd > b.arcEnd ? a : b),
    null
  )
  if (last) {
    const width = last.outerRadius - last.innerRadius
    const arcStart = last.arcEnd + MAX_FOLDER_GAP
    const { area } = placeFolder(files, new Map(), { arcStart, innerRadius, width })
    const isNarrower = files.every(({ size }) => cellOf(size) <= width)
    if (isNarrower && area.arcEnd <= 2 * Math.PI - MAX_FOLDER_GAP) {
      return { ring: { innerRadius, width }, arcStart }
    }
  }
  const edge = Math.max(...[...districts.values()].map((area) => area.outerRadius)) + RING_GAP
  const usableAngle = 2 * Math.PI - MAX_FOLDER_GAP
  const { innerRadius: newRadius, width } = fitRing([files], edge, usableAngle)
  return { ring: { innerRadius: newRadius, width }, arcStart: 0 }
}
