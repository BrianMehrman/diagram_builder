/**
 * The outer wall of a structure while the camera is near
 *
 * The wall fades as the interior shows. Once it has faded, clicks go through it: a translucent
 * wall in front of a room would take the click that is meant for the room.
 */

import * as THREE from 'three'
import { useXRayWall } from '../hooks/useXRayWall'
import { isWallClickThrough } from './membraneCrossFade'
import { useWallOpacity } from './membraneStore'

const NO_HIT = (): void => undefined
/** What a mesh does without this: the method of the class, called on the mesh it belongs to */
const DEFAULT_RAYCAST: THREE.Mesh['raycast'] = function (this: THREE.Mesh, raycaster, intersects) {
  THREE.Mesh.prototype.raycast.call(this, raycaster, intersects)
}

export interface Wall {
  /** 1 while the wall is solid; multiply the material's opacity by it */
  opacity: number
  /** The wall is faded: the material must be transparent and must not hide what is behind it */
  isFading: boolean
  /** The `raycast` of the wall mesh: it hits nothing once the wall lets clicks through */
  raycast: THREE.Mesh['raycast']
}

export function useWall(id: string): Wall {
  const membrane = useWallOpacity(id)
  // In x-ray mode every wall is see-through, near ones included. Only the membrane lets clicks pass.
  const opacity = Math.min(membrane, useXRayWall())
  return {
    opacity,
    isFading: opacity < 1,
    raycast: isWallClickThrough(membrane) ? NO_HIT : DEFAULT_RAYCAST,
  }
}
