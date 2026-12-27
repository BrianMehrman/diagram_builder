/**
 * Structure envelopes
 *
 * The box each structure (class, function, interface...) takes up in the world, found the way
 * the skins find it: where the layout stands it and how big `getBuildingConfig` makes it. Both
 * skins fill this same box, so one list serves them both. The list is built once per layout and
 * height encoding; looking up a point must stay cheap while the camera moves.
 */

import { getBuildingConfig } from '../components/buildingGeometry'
import type { EncodedHeightOptions } from '../views/heightUtils'
import type { PlacedNode } from '../layouts/city/placedNodes'
import type { Position3D } from '../../../shared/types'

/** The box of one structure; `min.y` is the ground it stands on */
export interface Envelope {
  id: string
  min: Position3D
  max: Position3D
}

/** The envelopes, sorted into a grid on the ground so a lookup only meets the near ones */
export interface EnvelopeIndex {
  byId: ReadonlyMap<string, Envelope>
  cells: ReadonlyMap<string, readonly Envelope[]>
}

/** Side of a grid cell. A little more than the usual building, so most envelopes fill one cell. */
const CELL_SIZE = 8

const cellOf = (coordinate: number): number => Math.floor(coordinate / CELL_SIZE)
const keyOf = (cellX: number, cellZ: number): string => `${cellX},${cellZ}`

export function buildEnvelopeIndex(envelopes: readonly Envelope[]): EnvelopeIndex {
  const byId = new Map<string, Envelope>()
  const cells = new Map<string, Envelope[]>()
  for (const envelope of envelopes) {
    byId.set(envelope.id, envelope)
    for (let cx = cellOf(envelope.min.x); cx <= cellOf(envelope.max.x); cx++) {
      for (let cz = cellOf(envelope.min.z); cz <= cellOf(envelope.max.z); cz++) {
        const key = keyOf(cx, cz)
        const inCell = cells.get(key)
        if (inCell) inCell.push(envelope)
        else cells.set(key, [envelope])
      }
    }
  }
  return { byId, cells }
}

export const EMPTY_ENVELOPES: EnvelopeIndex = buildEnvelopeIndex([])

/** The envelopes that may hold the point: all that touch the grid cell it is in */
export function envelopesNear(index: EnvelopeIndex, point: Position3D): readonly Envelope[] {
  return index.cells.get(keyOf(cellOf(point.x), cellOf(point.z))) ?? []
}

/** What the envelopes depend on besides the placement */
export interface EnvelopeOptions {
  encoding: EncodedHeightOptions['encoding']
  incomingEdgeCounts: ReadonlyMap<string, number>
  baseClassIds: ReadonlySet<string>
}

/** One envelope for every placed structure */
export function envelopesOf(
  placed: readonly PlacedNode[],
  { encoding, incomingEdgeCounts, baseClassIds }: EnvelopeOptions
): Envelope[] {
  return placed.map(({ node, position }) => {
    const { width, height, depth } = getBuildingConfig(
      node,
      { encoding, incomingEdgeCount: incomingEdgeCounts.get(node.id) ?? 0 },
      baseClassIds.has(node.id)
    ).geometry
    return {
      id: node.id,
      min: { x: position.x - width / 2, y: position.y, z: position.z - depth / 2 },
      max: { x: position.x + width / 2, y: position.y + height, z: position.z + depth / 2 },
    }
  })
}

/** Distance from a point to the box itself; 0 on the surface and inside */
export function distanceToEnvelope(point: Position3D, { min, max }: Envelope): number {
  const beyond = (value: number, low: number, high: number) =>
    Math.max(low - value, 0, value - high)
  return Math.hypot(
    beyond(point.x, min.x, max.x),
    beyond(point.y, min.y, max.y),
    beyond(point.z, min.z, max.z)
  )
}

/**
 * The envelopes that touch the grid cells within `range` of the point on the ground, each
 * once. A superset of those within `range`: the caller measures the exact distance.
 */
export function envelopesWithin(
  index: EnvelopeIndex,
  point: Position3D,
  range: number
): Envelope[] {
  const found = new Set<Envelope>()
  for (let cx = cellOf(point.x - range); cx <= cellOf(point.x + range); cx++) {
    for (let cz = cellOf(point.z - range); cz <= cellOf(point.z + range); cz++) {
      for (const envelope of index.cells.get(keyOf(cx, cz)) ?? []) found.add(envelope)
    }
  }
  return [...found]
}
