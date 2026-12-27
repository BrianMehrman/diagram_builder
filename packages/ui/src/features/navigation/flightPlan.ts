/**
 * Flight plan
 *
 * Where the camera ends a flight to a node. A file, class or function is looked at from outside,
 * as always. A method has no place of its own in the city, so the camera goes inside the
 * structure that holds it, to the front of the room (architect) or the cluster of leaves
 * (gardener) that is the method, and looks at it from the front of the structure: the name
 * is in front of the camera.
 */

import { layoutRooms } from '../canvas/components/buildings/roomLayout'
import { methodsByParent } from '../canvas/interior/methodIndex'
import { methodClumps, plantMethodCount } from '../canvas/skins/gardener/plantGrowth'
import type { EnvelopeIndex, Envelope } from '../canvas/hooks/structureEnvelopes'
import type { CameraView } from '../canvas/cityFraming'
import type { SkinId } from '../canvas/skins/types'
import type { IVMGraph, IVMNode, Position3D } from '../../shared/types'

/** Outside a node the camera stands this far above and in front of it */
export const CAMERA_OFFSET_Y = 5
export const CAMERA_OFFSET_Z = 10

/**
 * Inside, the camera stands this far behind the front wall: as far from the room, or the
 * cluster of leaves, as the structure allows, so that a room fits in the view and the camera is
 * not inside the thing it looks at.
 */
const FRONT_MARGIN = 0.1

interface FlightPlanInput {
  /** The node flown to, when it is known */
  node: IVMNode | undefined
  /** Where the caller says the node is: from the layout, or else from the parser, if anywhere */
  position: Position3D | undefined
  envelopes: EnvelopeIndex
  /** The full graph, which has the methods */
  graph: IVMGraph | undefined
  skin: SkinId
}

/** The point inside the structure that is the method: where the camera looks */
function methodFocus(
  { min, max }: Envelope,
  holder: IVMNode,
  siblings: readonly IVMNode[],
  index: number,
  skin: SkinId,
  rootPath: string
): Position3D | null {
  const size = { width: max.x - min.x, height: max.y - min.y, depth: max.z - min.z }
  const middle = { x: (min.x + max.x) / 2, y: min.y, z: (min.z + max.z) / 2 }
  const local =
    skin === 'architect'
      ? layoutRooms(siblings.length, size)[index]?.position
      : (() => {
          const [x, y, z] =
            methodClumps(holder, size, plantMethodCount(holder, siblings), rootPath)[index]
              ?.center ?? []
          return x === undefined || y === undefined || z === undefined ? undefined : { x, y, z }
        })()
  return local ? { x: middle.x + local.x, y: middle.y + local.y, z: middle.z + local.z } : null
}

export function planFlight({
  node,
  position,
  envelopes,
  graph,
  skin,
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
  const holder = graph?.nodes.find(({ id }) => id === node.parentId)
  const siblings = (graph && node.parentId && methodsByParent(graph).get(node.parentId)) || []
  const index = siblings.findIndex(({ id }) => id === node.id)
  const focus =
    holder && graph && index >= 0
      ? methodFocus(container, holder, siblings, index, skin, graph.metadata.rootPath)
      : null
  // Without a place for the method (not in the graph), look at the middle of the structure
  const look = focus ?? middle
  return {
    position: { x: middle.x, y: look.y, z: container.max.z - FRONT_MARGIN },
    target: look,
  }
}
