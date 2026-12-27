/**
 * Meadow
 *
 * The ground of the garden: patches of green that fade out around it.
 */

import * as THREE from 'three'
import { seededRandom } from '../../layout/seededRandom'
import type { SkinGroundProps } from '../types'

const DARK = new THREE.Color('#0f1c12')
const LIGHT = new THREE.Color('#1a3120')
/** From here to the edge the meadow fades out */
const FADE_START = 0.7

/** A disc of radius 1 with the colors in its corners */
function createDisc(): THREE.BufferGeometry {
  const disc = new THREE.RingGeometry(0, 1, 96, 32)
  const random = seededRandom('meadow')
  const { position } = disc.attributes
  const colors: number[] = []
  const color = new THREE.Color()
  for (let i = 0; i < (position?.count ?? 0); i++) {
    const radius = Math.hypot(position?.getX(i) ?? 0, position?.getY(i) ?? 0)
    color.copy(DARK).lerp(LIGHT, random())
    const alpha = Math.min(1, Math.max(0, (1 - radius) / (1 - FADE_START)))
    colors.push(color.r, color.g, color.b, alpha)
  }
  disc.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  return disc
}

const DISC = createDisc()
/** Before the roots (-1). It leaves no depth, so it never hides them. */
const BELOW_ROOTS_ORDER = -2

export function Meadow({ width, depth, opacity }: SkinGroundProps) {
  const radius = Math.max(width, depth) * 0.75
  return (
    <mesh
      name="meadow"
      geometry={DISC}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[radius, radius, 1]}
      renderOrder={BELOW_ROOTS_ORDER}
    >
      <meshBasicMaterial vertexColors transparent opacity={opacity} depthWrite={false} />
    </mesh>
  )
}
