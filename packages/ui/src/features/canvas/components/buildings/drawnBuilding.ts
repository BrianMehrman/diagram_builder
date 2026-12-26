/**
 * Drawn building: the one source for where a building is and how big it is on screen.
 *
 * Class buildings, function kiosks and everything that decorates them (cranes, lights, the
 * deprecated overlay) must agree on this, so they all ask here. A building stands on its plot
 * at `position` (the layout position, including the height of the plot), uses the footprint the
 * height encoding and base-class status give it, and is as tall as `getBuildingConfig` says.
 */

import { getBuildingConfig } from '../buildingGeometry'
import type { EncodedHeightOptions } from '../../views/heightUtils'
import type { IVMNode, Position3D } from '../../../../shared/types'

export interface DrawnBuilding {
  width: number
  height: number
  depth: number
  /** Centre of the box the building fills */
  center: Position3D
  /** Height of the roof above the ground */
  roofY: number
}

export interface DrawnBuildingOptions {
  encodingOptions?: EncodedHeightOptions
  isBaseClass?: boolean
}

export function getDrawnBuilding(
  node: IVMNode,
  position: Position3D,
  { encodingOptions, isBaseClass }: DrawnBuildingOptions = {}
): DrawnBuilding {
  const { width, height, depth } = getBuildingConfig(node, encodingOptions, isBaseClass).geometry
  return {
    width,
    height,
    depth,
    center: { x: position.x, y: position.y + height / 2, z: position.z },
    roofY: position.y + height,
  }
}
