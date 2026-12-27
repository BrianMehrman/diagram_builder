import * as THREE from 'three'
import type { Envelope } from '../../hooks/structureEnvelopes'
import type { Position3D } from '../../../../shared/types'

export const OUTLINE_COLOR = '#64748b'

/** Corners of one box outline: 12 edges, 2 corners each */
export const OUTLINE_CORNERS = 24

/** The outline of every box as one geometry (pairs of corners, for `lineSegments`) */
export function buildOutlineGeometry(envelopes: Iterable<Envelope>): THREE.BufferGeometry {
  const positions: number[] = []
  for (const { min, max } of envelopes) {
    const corners = [min, max]
    const edge = (a: Position3D, b: Position3D) => positions.push(a.x, a.y, a.z, b.x, b.y, b.z)
    for (const low of corners) {
      for (const other of corners) {
        // Four edges along each axis, between the two values on the other axes
        edge({ ...low, x: min.x, y: other.y, z: low.z }, { ...low, x: max.x, y: other.y, z: low.z })
        edge({ ...low, x: low.x, y: min.y, z: other.z }, { ...low, x: low.x, y: max.y, z: other.z })
        edge({ x: low.x, y: other.y, z: min.z }, { x: low.x, y: other.y, z: max.z })
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  return geometry
}
