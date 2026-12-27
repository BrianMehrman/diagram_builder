/**
 * Applies `interiorCameraParams` to the camera and the controls while the camera moves
 *
 * Everything happens on the objects themselves, once per frame: no React render and no store
 * write. The distance to the nearest structure is read ten times a second (a city may have
 * thousands, and the envelope index only meets the near ones); in between, the values follow
 * their target smoothly, so nothing snaps, not even when the distance jumps (an instant flight,
 * Home, another layout). The near plane is a projection update, so it is only applied when it
 * changed by a step anyone could see.
 */

import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useCanvasStore } from '../store'
import { distanceToEnvelope, envelopesWithin } from './structureEnvelopes'
import {
  DEFAULT_MOVE_SPEED,
  DEFAULT_NEAR,
  DEFAULT_ZOOM_SPEED,
  INTERIOR_OUTER_DISTANCE,
  interiorCameraParams,
  type InteriorCameraParams,
} from './interiorCameraParams'
import type { EnvelopeIndex } from './structureEnvelopes'

/** What of the active controls is scaled: orbit has a zoom speed, fly a movement speed */
export interface ScaledControls {
  zoomSpeed?: number
  movementSpeed?: number
}

/** The distance is read this often (seconds), as InteriorHost and the view mode do */
export const INTERIOR_CAMERA_INTERVAL_S = 0.1

/**
 * A camera that moved this far since the last reading is read again at once: a jump (an instant
 * flight, Home) must not wait for the next reading with the old values
 */
const REREAD_DISTANCE = 2

/**
 * How fast the values follow their target, per second. Tightening (a smaller near plane and
 * speed) is quick: it is what keeps a wall from clipping when the camera arrives. Loosening is
 * slower, so that leaving a building does not make the picture jump.
 */
const TIGHTEN_RATE = 15
const LOOSEN_RATE = 4

/** A relative change of the near plane smaller than this is not worth a projection update */
const NEAR_STEP = 0.02

/** Within this ratio of the target the value is the target, exactly */
const SNAP = 0.005

/** The longest step of time the smoothing believes in (a stalled tab must not jump) */
const MAX_DELTA_S = 0.1

const DEFAULTS: InteriorCameraParams = {
  near: DEFAULT_NEAR,
  moveSpeed: DEFAULT_MOVE_SPEED,
  zoomSpeed: DEFAULT_ZOOM_SPEED,
}

/** By its flag, not `instanceof`: the camera may come from another copy of three */
const isPerspective = (camera: THREE.Camera | null): camera is THREE.PerspectiveCamera =>
  camera !== null && (camera as THREE.PerspectiveCamera).isPerspectiveCamera === true

const isEmpty = (envelopes: EnvelopeIndex): boolean => envelopes.cells.size === 0

/** The distance from the point to the nearest structure; Infinity if none is within reach */
export function nearestStructureDistance(
  envelopes: EnvelopeIndex,
  point: { x: number; y: number; z: number }
): number {
  if (isEmpty(envelopes)) return Infinity
  let nearest = Infinity
  for (const envelope of envelopesWithin(envelopes, point, INTERIOR_OUTER_DISTANCE)) {
    nearest = Math.min(nearest, distanceToEnvelope(point, envelope))
    if (nearest === 0) break
  }
  return nearest
}

/** One value a step of the way to its target, in equal ratios per second */
function follow(value: number, target: number, delta: number): number {
  const ratio = target / value
  if (Math.abs(Math.log(ratio)) < SNAP) return target
  const rate = ratio < 1 ? TIGHTEN_RATE : LOOSEN_RATE
  return value * ratio ** (1 - Math.exp(-rate * delta))
}

interface Applied {
  camera: THREE.Camera | null
  controls: ScaledControls | null
  near: number
}

export function useInteriorCamera(getControls: () => ScaledControls | null): void {
  const values = useRef<InteriorCameraParams>({ ...DEFAULTS })
  const target = useRef<InteriorCameraParams>({ ...DEFAULTS })
  const lastRead = useRef(-Infinity)
  const readAt = useRef(new THREE.Vector3())
  const applied = useRef<Applied>({ camera: null, controls: null, near: DEFAULT_NEAR })

  useFrame(({ camera, clock }, delta) => {
    const { envelopes } = useCanvasStore.getState()
    if (isEmpty(envelopes)) {
      // No city (or no city layout): the exact defaults, at once
      values.current = { ...DEFAULTS }
      target.current = { ...DEFAULTS }
      lastRead.current = -Infinity
    } else {
      const due = clock.elapsedTime - lastRead.current >= INTERIOR_CAMERA_INTERVAL_S
      if (due || camera.position.distanceToSquared(readAt.current) > REREAD_DISTANCE ** 2) {
        lastRead.current = clock.elapsedTime
        readAt.current.copy(camera.position)
        target.current = interiorCameraParams(nearestStructureDistance(envelopes, camera.position))
      }
      const step = Math.min(delta, MAX_DELTA_S)
      const now = values.current
      values.current = {
        near: follow(now.near, target.current.near, step),
        moveSpeed: follow(now.moveSpeed, target.current.moveSpeed, step),
        zoomSpeed: follow(now.zoomSpeed, target.current.zoomSpeed, step),
      }
    }
    apply(camera, getControls(), values.current, target.current.near, applied.current)
  })

  // Leaving (the canvas goes away): hand the camera back as it was made
  useEffect(
    () => () => {
      const { camera, controls } = applied.current
      if (isPerspective(camera) && camera.near !== DEFAULT_NEAR) {
        camera.near = DEFAULT_NEAR
        camera.updateProjectionMatrix()
      }
      if (controls) setSpeeds(controls, DEFAULTS)
    },
    []
  )
}

function setSpeeds(controls: ScaledControls, { moveSpeed, zoomSpeed }: InteriorCameraParams) {
  if (typeof controls.zoomSpeed === 'number') controls.zoomSpeed = zoomSpeed
  if (typeof controls.movementSpeed === 'number') controls.movementSpeed = moveSpeed
}

function apply(
  camera: THREE.Camera,
  controls: ScaledControls | null,
  values: InteriorCameraParams,
  targetNear: number,
  applied: Applied
): void {
  if (isPerspective(camera)) {
    const another = applied.camera !== camera
    const stepped = Math.abs(Math.log(values.near / applied.near)) >= NEAR_STEP
    const arrived = values.near === targetNear && values.near !== applied.near
    if (another || stepped || arrived) {
      camera.near = values.near
      camera.updateProjectionMatrix()
      applied.near = values.near
    }
  }
  applied.camera = camera
  // Controls are made again when the mode switches: the new ones get the values at once
  if (controls) setSpeeds(controls, values)
  applied.controls = controls
}
