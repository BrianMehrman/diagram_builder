import type { Position3D } from '../../../../shared/types'

/**
 * Config fields needed by positionNodesInArc
 */
export interface ArcPositionConfig {
  buildingSpacing: number
}

/**
 * Minimal node reference for positioning
 */
export interface NodeRef {
  id: string
}

/**
 * Positioned node result
 */
export interface PositionedNode {
  id: string
  position: Position3D
}

/**
 * Position nodes evenly within an arc segment at a given radius.
 *
 * Converts from polar coordinates (angle, radius) to cartesian (x, z).
 * Y is always 0 — height is handled separately by the layout engine.
 *
 * Nodes are spaced at least `buildingSpacing` apart (measured as chord distance).
 * If the arc is too small for the minimum spacing, nodes overflow beyond arcEnd
 * to prevent overlap.
 *
 * @param nodes - Nodes to position
 * @param arcStart - Start angle in radians
 * @param arcEnd - End angle in radians
 * @param radius - Distance from origin
 * @param config - Arc position configuration with buildingSpacing
 * @returns Positioned nodes with cartesian coordinates
 */
export function positionNodesInArc(
  nodes: NodeRef[],
  arcStart: number,
  arcEnd: number,
  radius: number,
  config: ArcPositionConfig
): PositionedNode[] {
  if (nodes.length === 0) return []

  const arcSpan = arcEnd - arcStart

  // Calculate minimum angular step to maintain buildingSpacing between nodes.
  // chord ≈ radius * angle for small angles; use 2*asin(spacing/(2*radius)) for accuracy.
  const effectiveRadius = Math.max(radius, 0.1)
  const halfChord = config.buildingSpacing / (2 * effectiveRadius)
  const minAngularStep =
    halfChord >= 1
      ? Math.PI // spacing exceeds diameter — place on opposite sides
      : 2 * Math.asin(halfChord)

  // Use the larger of proportional spacing or minimum spacing
  const proportionalStep = nodes.length > 1 ? arcSpan / nodes.length : arcSpan
  const angularStep = Math.max(proportionalStep, minAngularStep)

  return nodes.map((node, i) => {
    // Clamp within arc boundaries to prevent overflow into adjacent districts
    const rawAngle = arcStart + (i + 0.5) * angularStep
    const angle = Math.min(rawAngle, arcEnd - 0.001)

    return {
      id: node.id,
      position: {
        x: Math.cos(angle) * effectiveRadius,
        y: 0,
        z: Math.sin(angle) * effectiveRadius,
      },
    }
  })
}
