/**
 * DeprecatedOverlay Component
 *
 * Wraps a building with a dark, striped "boarded-up" appearance when its node is deprecated.
 * The box comes from the drawn building (see getDrawnBuilding), so it encloses the class or
 * kiosk that is really on screen, and one material is shared by every overlay in the city.
 *
 * The caller decides whether a node qualifies (via deprecatedUtils). Methods have no building
 * of their own, so a deprecated method gets no overlay; only the details panel shows it.
 */

import * as THREE from 'three'
import { useCanvasStore } from '../../store'
import type { DrawnBuilding } from '../buildings/drawnBuilding'
import { getDeprecatedOverlayBox } from './deprecatedOverlayBox'
import {
  DEPRECATED_COLOR,
  DEPRECATED_STRIPE_COLOR,
  DEPRECATED_ROUGHNESS,
  DEPRECATED_METALNESS,
} from './deprecatedUtils'

export interface DeprecatedOverlayProps {
  building: DrawnBuilding
}

/** Stripe width in UV space */
const STRIPE_REPEAT = 8

/** Striped canvas texture for the boarded-up look */
function createStripedTexture(): THREE.CanvasTexture {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return new THREE.CanvasTexture(canvas)

  ctx.fillStyle = DEPRECATED_COLOR
  ctx.fillRect(0, 0, size, size)

  ctx.strokeStyle = DEPRECATED_STRIPE_COLOR
  ctx.lineWidth = 4
  for (let i = -size; i < size * 2; i += 12) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i + size, size)
    ctx.stroke()
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(STRIPE_REPEAT, STRIPE_REPEAT)
  return texture
}

/** One material, made when the first overlay is drawn and shared by all the others */
let sharedMaterial: THREE.MeshStandardMaterial | null = null

export function getDeprecatedMaterial(): THREE.MeshStandardMaterial {
  sharedMaterial ??= new THREE.MeshStandardMaterial({
    map: createStripedTexture(),
    transparent: true,
    opacity: 0.7,
    roughness: DEPRECATED_ROUGHNESS,
    metalness: DEPRECATED_METALNESS,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  return sharedMaterial
}

/** Frees the shared material and its texture (tests; the app keeps it for its lifetime) */
export function disposeDeprecatedMaterial(): void {
  sharedMaterial?.map?.dispose()
  sharedMaterial?.dispose()
  sharedMaterial = null
}

export function DeprecatedOverlay({ building }: DeprecatedOverlayProps) {
  const deprecatedEnabled = useCanvasStore((s) => s.citySettings.atmosphereOverlays.deprecated)
  if (!deprecatedEnabled) return null

  const box = getDeprecatedOverlayBox(building)
  return (
    <mesh position={[box.center.x, box.center.y, box.center.z]} material={getDeprecatedMaterial()}>
      <boxGeometry args={[box.width, box.height, box.depth]} />
    </mesh>
  )
}
