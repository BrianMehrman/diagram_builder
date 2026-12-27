/**
 * ConstructionCrane Component
 *
 * Iconic crane silhouette placed on top of buildings with high recent
 * change frequency (top 10% by changeCount). Visible at LOD 3+ only.
 *
 * The caller decides whether a node qualifies (via craneUtils);
 * this component simply renders the geometry when conditions are met.
 */

import * as THREE from 'three'
import { useCanvasStore } from '../../store'
import { computeCraneDimensions } from './craneUtils'
import type { IVMNode, Position3D } from '../../../../shared/types'

export interface ConstructionCraneProps {
  node: IVMNode
  position: Position3D
  /** Height of the building itself: sizes the crane */
  buildingHeight: number
  /** Height of the roof above the ground: where the crane stands */
  roofY: number
}

/** Construction yellow/orange */
const CRANE_COLOR = '#F59E0B'

/** One material, made when the first crane is drawn and shared by all the others */
let sharedMaterial: THREE.MeshStandardMaterial | null = null

export function getCraneMaterial(): THREE.MeshStandardMaterial {
  sharedMaterial ??= new THREE.MeshStandardMaterial({
    color: CRANE_COLOR,
    roughness: 0.6,
    metalness: 0.3,
  })
  return sharedMaterial
}

/** Frees the shared material (tests; the app keeps it for its lifetime) */
export function disposeCraneMaterial(): void {
  sharedMaterial?.dispose()
  sharedMaterial = null
}

export function ConstructionCrane({ position, buildingHeight, roofY }: ConstructionCraneProps) {
  const lodLevel = useCanvasStore((s) => s.lodLevel)
  const cranesEnabled = useCanvasStore((s) => s.citySettings.atmosphereOverlays.cranes)

  const material = getCraneMaterial()

  // AC-5: visible at LOD 3+ only
  // AC-3: toggleable via atmosphereOverlays.cranes
  if (lodLevel < 3 || !cranesEnabled) return null

  const { poleHeight, armLength, hookLength } = computeCraneDimensions(buildingHeight)

  return (
    <group position={[position.x, roofY, position.z]}>
      {/* Vertical pole */}
      <mesh position={[0, poleHeight / 2, 0]} material={material}>
        <boxGeometry args={[0.15, poleHeight, 0.15]} />
      </mesh>

      {/* Horizontal arm — offset to one side */}
      <mesh position={[armLength / 2, poleHeight, 0]} material={material}>
        <boxGeometry args={[armLength, 0.1, 0.1]} />
      </mesh>

      {/* Hook — dangling from arm tip */}
      <mesh position={[armLength, poleHeight - hookLength / 2, 0]} material={material}>
        <boxGeometry args={[0.05, hookLength, 0.05]} />
      </mesh>
    </group>
  )
}
