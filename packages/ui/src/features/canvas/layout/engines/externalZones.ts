/**
 * External zones
 *
 * External libraries stand on a circle outside the city, in one arc per kind of infrastructure.
 */

import type { IVMNode } from '../../../../shared/types'
import type { ExternalZoneLayout } from '../types'
import { compareKeys } from './layoutKeys'
import { positionNodesInArc } from './radialLayoutUtils'

/**
 * Metadata for an infrastructure zone arc on the outermost ring.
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

/**
 * Fixed zone order for consistent positioning across re-renders.
 * Zones appear in this order clockwise around the outermost ring.
 */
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

/** Angle between two zones */
const ZONE_GAP = 0.1
/** Distance between two libraries */
const SPACING = 6
/** Distance from the last ring of the city */
const DISTANCE = 20

const typeOf = (node: IVMNode) =>
  (node.metadata?.properties?.infrastructureType as string | undefined) ?? 'general'

/** Known zones first, in their fixed order, then all others by name */
function orderOf(type: string): number {
  const index = (ZONE_ORDER as readonly string[]).indexOf(type)
  return index < 0 ? ZONE_ORDER.length : index
}

/** Positions the libraries around a city that reaches as far as `cityRadius` */
export function layoutExternalZones(
  nodes: IVMNode[],
  cityRadius: number,
  density: number
): ExternalZoneLayout[] {
  if (nodes.length === 0) return []

  // A tight city keeps the libraries this far apart, or they would overlap
  const spacing = SPACING * Math.max(1, density)
  const radius = Math.max(
    cityRadius + DISTANCE * Math.max(0.5, density),
    (nodes.length * spacing) / (2 * Math.PI)
  )

  const byType = new Map<string, IVMNode[]>()
  for (const node of nodes) byType.set(typeOf(node), [...(byType.get(typeOf(node)) ?? []), node])
  const zones = [...byType].sort(([a], [b]) => orderOf(a) - orderOf(b) || compareKeys(a, b))

  const usableAngle = Math.max(0, 2 * Math.PI - ZONE_GAP * zones.length)
  let arcStart = 0
  return zones.map(([type, members]) => {
    const arcEnd = arcStart + (members.length / nodes.length) * usableAngle
    // The nodes come sorted by path and id, which decides between equal labels
    const sorted = [...members].sort((a, b) =>
      compareKeys(a.metadata.label ?? '', b.metadata.label ?? '')
    )
    const placed = positionNodesInArc(sorted, arcStart, arcEnd, radius, {
      buildingSpacing: spacing,
    })
    const zone: ExternalZoneLayout = {
      zoneMetadata: { type, arcStart, arcEnd, nodeCount: members.length },
      nodes: placed.map(({ id, position }) => ({ nodeId: id, position })),
    }
    arcStart = arcEnd + ZONE_GAP
    return zone
  })
}
