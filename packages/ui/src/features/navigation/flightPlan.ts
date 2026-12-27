/**
 * Flight plan
 *
 * Where the camera ends a flight to a node. A file, class or function is looked at from outside,
 * as always. A method has no place of its own in the city, so the camera goes inside the
 * structure that holds it.
 */

import { CELL_CORE_RATIO } from '../canvas/hooks/deriveViewMode'
import type { EnvelopeIndex } from '../canvas/hooks/structureEnvelopes'
import type { CameraView } from '../canvas/cityFraming'
import type { IVMNode, Position3D } from '../../shared/types'

/** Outside a node the camera stands this far above and in front of it */
export const CAMERA_OFFSET_Y = 5
export const CAMERA_OFFSET_Z = 10

/** Inside, the camera stands this part of the depth in front of the middle: well within the core */
const INSIDE_OFFSET_RATIO = CELL_CORE_RATIO * 0.3

interface FlightPlanInput {
  /** The node flown to, when it is known */
  node: IVMNode | undefined
  /** Where the caller says the node is: from the layout, or else from the parser, if anywhere */
  position: Position3D | undefined
  envelopes: EnvelopeIndex
  layoutPositions: ReadonlyMap<string, Position3D>
}

export function planFlight({
  node,
  position,
  envelopes,
  layoutPositions,
}: FlightPlanInput): CameraView | null {
  const container =
    node?.type === 'method' && node.parentId ? envelopes.byId.get(node.parentId) : null
  if (!node || !container) {
    if (!position) return null
    return {
      position: { x: position.x, y: position.y + CAMERA_OFFSET_Y, z: position.z + CAMERA_OFFSET_Z },
      target: position,
    }
  }

  const middle = {
    x: (container.min.x + container.max.x) / 2,
    y: (container.min.y + container.max.y) / 2,
    z: (container.min.z + container.max.z) / 2,
  }
  const height = container.max.y - container.min.y
  const depth = container.max.z - container.min.z
  // Look at the method's own height if the city gives it a place inside the structure
  const own = layoutPositions.get(node.id)
  const isHeld =
    own &&
    own.x >= container.min.x &&
    own.x <= container.max.x &&
    own.y >= container.min.y &&
    own.y <= container.max.y &&
    own.z >= container.min.z &&
    own.z <= container.max.z
  const lookY = own && isHeld ? own.y : middle.y
  // The camera itself stays in the inner core, so the view reads as deep inside
  const reach = (height * CELL_CORE_RATIO) / 2
  const cameraY = Math.min(Math.max(lookY, middle.y - reach), middle.y + reach)
  return {
    position: { x: middle.x, y: cameraY, z: middle.z + depth * INSIDE_OFFSET_RATIO },
    target: { x: middle.x, y: lookY, z: middle.z },
  }
}
