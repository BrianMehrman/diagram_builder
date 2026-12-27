/**
 * External zones
 *
 * External libraries stand around the city, grouped by kind of infrastructure. A library that
 * was there before keeps its place; a new one goes to the nearest free place in its group.
 */

import type { IVMNode, Position3D } from '../../../../shared/types'
import type { ExternalZoneLayout } from '../types'
import { round } from './districtPlacement'
import { compareKeys, relativeId } from './layoutKeys'

/**
 * Metadata for the zone of one kind of infrastructure.
 */
export interface InfrastructureZoneMetadata {
  /** Infrastructure type identifier */
  type: string
  /** Start angle of the zone arc in radians */
  arcStart: number
  /** End angle of the zone arc in radians */
  arcEnd: number
  /** Number of nodes in this zone */
  nodeCount: number
}

/** Where a library stands at density 1 */
export interface LibrarySpot {
  x: number
  z: number
}

/** Order of the zones around a city that is planned from nothing */
const ZONE_ORDER = [
  'database',
  'api',
  'queue',
  'cache',
  'auth',
  'logging',
  'filesystem',
  'general',
] as const

const FULL_CIRCLE = 2 * Math.PI
/** Angle between two zones */
const ZONE_GAP = 0.1
/** Distance between two libraries. A tight city brings them up to a quarter closer together. */
export const LIBRARY_SPACING = 8
/** Distance from the last ring of the city; half of it is left when the city has grown */
const DISTANCE = 20

const typeOf = (node: IVMNode) =>
  (node.metadata?.properties?.infrastructureType as string | undefined) ?? 'general'

/** Known zones first, in their fixed order, then all others by name */
function orderOf(type: string): number {
  const index = (ZONE_ORDER as readonly string[]).indexOf(type)
  return index < 0 ? ZONE_ORDER.length : index
}

/** The libraries per zone, sorted by name. Nodes with one name stay in the order they came in. */
function groupByZone(nodes: IVMNode[]): Array<[string, IVMNode[]]> {
  const byType = new Map<string, IVMNode[]>()
  for (const node of nodes) byType.set(typeOf(node), [...(byType.get(typeOf(node)) ?? []), node])
  for (const members of byType.values()) {
    members.sort((a, b) => compareKeys(a.metadata.label ?? '', b.metadata.label ?? ''))
  }
  return [...byType].sort(([a], [b]) => orderOf(a) - orderOf(b) || compareKeys(a, b))
}

const spotAt = (angle: number, radius: number): LibrarySpot => ({
  x: round(Math.cos(angle) * radius),
  z: round(Math.sin(angle) * radius),
})

/** Angle from 0 up to a full circle */
const angleOf = ({ x, z }: LibrarySpot) => (Math.atan2(z, x) + FULL_CIRCLE) % FULL_CIRCLE

/** Spreads the libraries over the whole circle, in as many rows as they need */
function planFromNothing(
  zones: Array<[string, IVMNode[]]>,
  radius: number,
  keyOf: (node: IVMNode) => string
): Map<string, LibrarySpot> {
  const count = zones.reduce((sum, [, members]) => sum + members.length, 0)
  const step = Math.max(0, FULL_CIRCLE - ZONE_GAP * zones.length) / count
  const rows = Math.ceil(LIBRARY_SPACING / (step * radius))

  const spots = new Map<string, LibrarySpot>()
  let arcStart = 0
  for (const [, members] of zones) {
    members.forEach((node, i) => {
      const row = spots.size % rows
      spots.set(keyOf(node), spotAt(arcStart + (i + 0.5) * step, radius + row * LIBRARY_SPACING))
    })
    arcStart += members.length * step + ZONE_GAP
  }
  return spots
}

/** The middle of the widest stretch without libraries */
function widestGap(spots: LibrarySpot[]): number {
  const angles = spots.map(angleOf).sort((a, b) => a - b)
  let [middle, widest] = [0, 0]
  angles.forEach((angle, i) => {
    const next = angles[i + 1] ?? (angles[0] ?? 0) + FULL_CIRCLE
    if (next - angle > widest) [middle, widest] = [(angle + next) / 2, next - angle]
  })
  return middle
}

/** The middle of a group. Not the mean of the angles: 1 and 359 degrees are next to each other. */
function middleOf(spots: LibrarySpot[]): number {
  const sum = (part: (angle: number) => number) =>
    spots.reduce((total, spot) => total + part(angleOf(spot)), 0)
  return Math.atan2(sum(Math.sin), sum(Math.cos))
}

/** The free spot nearest to an angle: on the first row, or behind it when that is full */
function findSpot(angle: number, radius: number, taken: LibrarySpot[]): LibrarySpot {
  for (let row = radius; ; row += LIBRARY_SPACING) {
    const steps = Math.ceil(Math.PI * row)
    for (let i = 0; i <= steps; i++) {
      for (const direction of i === 0 ? [1] : [1, -1]) {
        const spot = spotAt(angle + (direction * i) / row, row)
        const isFree = taken.every(
          (other) => Math.hypot(spot.x - other.x, spot.z - other.z) >= LIBRARY_SPACING
        )
        if (isFree) return spot
      }
    }
  }
}

/**
 * Where each library stands at density 1, by relative id.
 *
 * @param cityRadius - How far the city reaches at density 1
 * @param memory - The spots in the city before this one
 */
export function planLibraries(
  nodes: IVMNode[],
  rootPath: string | null | undefined,
  cityRadius: number,
  memory: ReadonlyMap<string, LibrarySpot> = new Map()
): Map<string, LibrarySpot> {
  const keyOf = (node: IVMNode) => relativeId(node.id, rootPath)
  const zones = groupByZone(nodes)
  const kept = new Map(
    nodes.flatMap((node): Array<[string, LibrarySpot]> => {
      const spot = memory.get(keyOf(node))
      return spot ? [[keyOf(node), spot]] : []
    })
  )
  if (nodes.length === 0) return kept
  if (kept.size === 0) return planFromNothing(zones, cityRadius + DISTANCE, keyOf)

  const radiusOf = ({ x, z }: LibrarySpot) => Math.hypot(x, z)
  let first = Math.min(...[...kept.values()].map(radiusOf))
  // The city has grown up to the libraries: all of them make room
  const missing = cityRadius + DISTANCE / 2 - first
  if (missing > 0) {
    first += missing
    for (const [key, spot] of kept) {
      kept.set(key, spotAt(angleOf(spot), radiusOf(spot) + missing))
    }
  }

  for (const [, members] of zones) {
    const zone = members.flatMap((node) => kept.get(keyOf(node)) ?? [])
    for (const node of members) {
      if (kept.has(keyOf(node))) continue
      const taken = [...kept.values()]
      const spot = findSpot(zone.length > 0 ? middleOf(zone) : widestGap(taken), first, taken)
      kept.set(keyOf(node), spot)
      zone.push(spot)
    }
  }
  return kept
}

/**
 * The libraries as they are drawn. They stay as far from the edge of the city as planned, and
 * move out with a wider city.
 */
export function layoutExternalZones(
  nodes: IVMNode[],
  rootPath: string | null | undefined,
  spots: ReadonlyMap<string, LibrarySpot>,
  plannedRadius: number,
  drawnRadius: number,
  density: number
): ExternalZoneLayout[] {
  const draw = (spot: LibrarySpot): Position3D => {
    if (density === 1) return { x: spot.x, y: 0, z: spot.z }
    const planned = Math.hypot(spot.x, spot.z)
    const radius = drawnRadius + (planned - plannedRadius) * Math.max(1, density)
    return { x: (spot.x / planned) * radius, y: 0, z: (spot.z / planned) * radius }
  }

  return groupByZone(nodes).map(([type, members]) => {
    const placed = members.flatMap((node) => {
      const spot = spots.get(relativeId(node.id, rootPath))
      return spot ? [{ nodeId: node.id, spot }] : []
    })
    const angles = placed.map(({ spot }) => angleOf(spot))
    const margin = ZONE_GAP / 4
    return {
      zoneMetadata: {
        type,
        arcStart: Math.min(...angles) - margin,
        arcEnd: Math.max(...angles) + margin,
        nodeCount: members.length,
      },
      nodes: placed.map(({ nodeId, spot }) => ({ nodeId, position: draw(spot) })),
    }
  })
}
