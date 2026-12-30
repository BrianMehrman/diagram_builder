/**
 * District placement
 *
 * Plans where the plot of every file goes. The files of the top folder stand in rows in the
 * center. Every other folder gets an arc on the ring of its depth, where its files stand in
 * columns, in coupling order. No two plots overlap.
 *
 * Why not: each plot has a square cell that it fits in at any angle. A column is as wide as its
 * widest cell, measured on the inner edge of the ring, and farther out there is only more room.
 */

import { orderByCoupling, type Coupling } from './couplingOrder'
import { compareKeys, TOP_FOLDER } from './layoutKeys'

export interface PlotInput {
  /** Path relative to the repository */
  key: string
  /** Folder of the file */
  district: string
  /** Number of folders the file is in: 0 is the center */
  depth: number
  /** Width and depth of the plot */
  size: number
}

export interface PlacedPlot {
  x: number
  z: number
  size: number
  district: string
}

/** The ground of a folder */
export interface DistrictArea {
  arcStart: number
  arcEnd: number
  innerRadius: number
  outerRadius: number
}

/** A city at density 1 */
export interface CityPlan {
  plots: Map<string, PlacedPlot>
  /** By folder. The top folder is always there: its ground is the center. */
  districts: Map<string, DistrictArea>
}

/** Free ground between two rings, and between the center and the first ring */
export const RING_GAP = 2

const MIN_CENTER_RADIUS = 16
/** Room around the plots in the center, for new files */
const CENTER_ROOM = 12
export const CENTER_PLOT_GAP = 2
const MIN_RING_WIDTH = 20
const RING_WIDTH_STEP = 10
/** Angle between two folders */
export const MAX_FOLDER_GAP = 0.05
/** The part of the circle that all gaps together may take */
const MAX_GAP_SHARE = 0.1
/** Every folder has this much more room than it needs, and room for one more plot of size 8 */
const FOLDER_ROOM = 1.25

/** Width of the cell of a plot: the plot and 1 of free ground fit in it at any angle */
export const cellOf = (size: number) => (size + 1) * Math.SQRT2

/** Two decimals, so that stored and computed cities are equal in every browser. Never -0. */
export const round = (value: number) => Math.round(value * 100) / 100 || 0

/** True when two plots cover the same ground */
export function plotsOverlap(a: PlacedPlot, b: PlacedPlot): boolean {
  const reach = (a.size + b.size) / 2 - 1e-6
  return Math.abs(a.x - b.x) < reach && Math.abs(a.z - b.z) < reach
}

/** Distance from the middle of the city to the farthest corner of a plot */
export const farthestCorner = ({ x, z, size }: PlacedPlot) =>
  Math.hypot(Math.abs(x) + size / 2, Math.abs(z) + size / 2)

/** The files in the order in which a folder is laid out; measure a folder with this order, too */
export function inCouplingOrder(files: PlotInput[], coupling: Coupling): PlotInput[] {
  const byKey = new Map(files.map((file) => [file.key, file]))
  return orderByCoupling([...byKey.keys()], coupling).flatMap((key) => byKey.get(key) ?? [])
}

/** Rows of about equal width around the origin, so the group is roughly square */
function placeCenter(files: PlotInput[]): Map<string, PlacedPlot> {
  const plots = new Map<string, PlacedPlot>()
  const widthOf = (items: PlotInput[]) =>
    items.reduce((sum, { size }) => sum + size + CENTER_PLOT_GAP, 0)
  const depthOfRow = (items: PlotInput[]) =>
    Math.max(...items.map(({ size }) => size)) + CENTER_PLOT_GAP

  const area = files.reduce((sum, { size }) => sum + (size + CENTER_PLOT_GAP) ** 2, 0)
  const maxWidth = Math.sqrt(area)
  const rows: PlotInput[][] = []
  for (const file of files) {
    const row = rows.at(-1)
    if (row && widthOf([...row, file]) <= maxWidth) row.push(file)
    else rows.push([file])
  }

  let z = -rows.reduce((sum, row) => sum + depthOfRow(row), 0) / 2
  for (const row of rows) {
    const depth = depthOfRow(row)
    let x = -widthOf(row) / 2
    for (const { key, size, district } of row) {
      const width = size + CENTER_PLOT_GAP
      plots.set(key, { x: round(x + width / 2), z: round(z + depth / 2), size, district })
      x += width
    }
    z += depth
  }
  return plots
}

interface Column {
  files: PlotInput[]
  /** The widest cell */
  width: number
}

/** Fills columns from the inside out */
function toColumns(files: PlotInput[], ringWidth: number): Column[] {
  const columns: Column[] = []
  let used = 0
  for (const file of files) {
    const cell = cellOf(file.size)
    const column = columns.at(-1)
    if (column && used + cell <= ringWidth) {
      column.files.push(file)
      column.width = Math.max(column.width, cell)
      used += cell
    } else {
      columns.push({ files: [file], width: cell })
      used = cell
    }
  }
  return columns
}

/** Length of the inner edge a folder should get, with its spare room */
function lengthWithRoom(columns: Column[]): number {
  const length = columns.reduce((sum, { width }) => sum + width, 0)
  return Math.max(length * FOLDER_ROOM, length + cellOf(8))
}

function placeColumns(
  columns: Column[],
  { arcStart, innerRadius }: { arcStart: number; innerRadius: number }
): Map<string, PlacedPlot> {
  const plots = new Map<string, PlacedPlot>()
  let along = 0
  for (const { files, width } of columns) {
    const angle = arcStart + (along + width / 2) / innerRadius
    let radius = innerRadius
    for (const { key, size, district } of files) {
      const middle = radius + cellOf(size) / 2
      plots.set(key, {
        x: round(Math.cos(angle) * middle),
        z: round(Math.sin(angle) * middle),
        size,
        district,
      })
      radius += cellOf(size)
    }
    along += width
  }
  return plots
}

/** One folder on a ring, on an arc of only the length it needs */
export function placeFolder(
  files: PlotInput[],
  coupling: Coupling,
  ring: { arcStart: number; innerRadius: number; width: number }
): { plots: Map<string, PlacedPlot>; area: DistrictArea } {
  const columns = toColumns(inCouplingOrder(files, coupling), ring.width)
  return {
    plots: placeColumns(columns, ring),
    area: {
      arcStart: ring.arcStart,
      arcEnd: ring.arcStart + lengthWithRoom(columns) / ring.innerRadius,
      innerRadius: ring.innerRadius,
      outerRadius: ring.innerRadius + ring.width,
    },
  }
}

/**
 * The size of a ring for these folders, outside `edge`. A wider ring needs less length, so it is
 * widened until its length does not push it far outside.
 */
export function fitRing(folders: PlotInput[][], edge: number, usableAngle: number) {
  let width = Math.max(
    MIN_RING_WIDTH,
    ...folders.flatMap((files) => files.map(({ size }) => cellOf(size)))
  )
  const measure = () => {
    const items = folders.map((files) => {
      const columns = toColumns(files, width)
      return { columns, length: lengthWithRoom(columns) }
    })
    const length = items.reduce((sum, item) => sum + item.length, 0)
    return { items, length, needed: length / usableAngle }
  }
  let ring = measure()
  while (ring.needed > edge + width) {
    width += RING_WIDTH_STEP
    ring = measure()
  }
  return { ...ring, width, innerRadius: round(Math.max(edge, ring.needed) + 0.005) }
}

/** Plans a new city. The same files and coupling give the same city, whatever their order. */
export function planCity(files: PlotInput[], coupling: Coupling): CityPlan {
  const top = files.filter(({ depth }) => depth === 0)
  const plots = placeCenter(inCouplingOrder(top, coupling))
  const centerRadius = Math.max(
    MIN_CENTER_RADIUS,
    ...[...plots.values()].map((plot) => farthestCorner(plot) + CENTER_ROOM)
  )
  const districts = new Map<string, DistrictArea>([
    [TOP_FOLDER, { arcStart: 0, arcEnd: 2 * Math.PI, innerRadius: 0, outerRadius: centerRadius }],
  ])

  const rings = new Map<number, Map<string, PlotInput[]>>()
  for (const file of files) {
    if (file.depth === 0) continue
    const folders = rings.get(file.depth) ?? new Map<string, PlotInput[]>()
    folders.set(file.district, [...(folders.get(file.district) ?? []), file])
    rings.set(file.depth, folders)
  }

  let edge = centerRadius + RING_GAP
  for (const [, folders] of [...rings].sort(([a], [b]) => a - b)) {
    const ordered = [...folders]
      .sort(([a], [b]) => compareKeys(a, b))
      .map(([id, members]) => ({ id, files: inCouplingOrder(members, coupling) }))
    const gap = Math.min(MAX_FOLDER_GAP, (MAX_GAP_SHARE * 2 * Math.PI) / ordered.length)
    const usableAngle = 2 * Math.PI - gap * ordered.length

    const ring = fitRing(
      ordered.map((folder) => folder.files),
      edge,
      usableAngle
    )
    const { innerRadius, width } = ring
    const outerRadius = round(innerRadius + width)
    let arcStart = 0
    for (const [i, { columns, length }] of ring.items.entries()) {
      const id = ordered[i]?.id ?? ''
      const arcEnd = arcStart + (usableAngle * length) / ring.length
      districts.set(id, { arcStart, arcEnd, innerRadius, outerRadius })
      for (const [key, plot] of placeColumns(columns, { arcStart, innerRadius })) {
        plots.set(key, plot)
      }
      arcStart = arcEnd + gap
    }
    edge = outerRadius + RING_GAP
  }
  return { plots, districts }
}
