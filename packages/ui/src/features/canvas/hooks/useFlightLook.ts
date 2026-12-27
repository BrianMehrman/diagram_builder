/**
 * Turns the camera toward where a flight looks, in fly mode (see `flightLook`)
 *
 * During the flight the camera turns toward the target with a smooth pull, from the way it
 * looked when the flight began; on arrival it looks exactly at the target. After that the
 * person steers freely. Orbit mode needs none of this: its controls look at the target.
 */

import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useCanvasStore, type ControlMode } from '../store'
import { useFlightLook } from './flightLook'
import type { Position3D } from '../../../shared/types'

/** How fast the camera turns, per second: after the flight (1.5 s) nothing is left to turn */
const TURN_RATE = 6

const UP = new THREE.Vector3(0, 1, 0)
const matrix = new THREE.Matrix4()
const eye = new THREE.Vector3()
const point = new THREE.Vector3()

/** The orientation of a camera at `from` that looks at `target`; null if they are the same place */
export function lookQuaternion(
  from: Position3D,
  target: Position3D,
  into = new THREE.Quaternion()
): THREE.Quaternion | null {
  eye.set(from.x, from.y, from.z)
  point.set(target.x, target.y, target.z)
  if (eye.distanceToSquared(point) < 1e-12) return null
  return into.setFromRotationMatrix(matrix.lookAt(eye, point, UP))
}

const wanted = new THREE.Quaternion()

export function useFlightLookTurn(controlMode: ControlMode): void {
  useFrame(({ camera }, delta) => {
    const { target, arrived, clear } = useFlightLook.getState()
    if (!target) return
    const { isFlying, camera: view } = useCanvasStore.getState()
    // A flight that ended without arriving (cancelled) leaves the camera as it is
    if (!isFlying && !arrived) return clear()
    if (controlMode !== 'fly') {
      if (arrived) clear()
      return
    }
    // The flight decides where the camera is; the turn follows it
    camera.position.set(view.position.x, view.position.y, view.position.z)
    if (!lookQuaternion(view.position, target, wanted)) return clear()
    if (arrived) {
      camera.quaternion.copy(wanted)
      clear()
    } else {
      camera.quaternion.slerp(wanted, 1 - Math.exp(-TURN_RATE * delta))
    }
  })
}
