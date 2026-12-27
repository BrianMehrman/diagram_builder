import * as THREE from 'three'
import type { IVMNode, Position3D } from '../../../../shared/types'
import type { EncodedHeightOptions } from '../../views/heightUtils'
import type { BatchInstance } from '../InstancedBatch'
import { getMethodCount } from './floorBandUtils'

export type SmallBuildingKind = 'variable' | 'enum' | 'interface'

export interface SmallBuildingItem {
  id: string
  node: IVMNode
  position: Position3D
  encodingOptions: EncodedHeightOptions
}

/** The kind to draw a node as, or null when it needs a building of its own */
export function smallBuildingKind(node: IVMNode): SmallBuildingKind | null {
  if (node.type === 'variable' || node.type === 'enum') return node.type
  // One with methods has a colored floor for each
  return node.type === 'interface' && getMethodCount(node) === 0 ? 'interface' : null
}

/** The edges of all buildings in one geometry. It always has a `color` attribute. */
export function buildEdgeLines(
  geometry: THREE.BufferGeometry,
  buildings: BatchInstance[],
  color: string | null
): THREE.BufferGeometry {
  const edges = new THREE.EdgesGeometry(geometry, 15)
  const corners = edges.getAttribute('position')
  const positions = new Float32Array(buildings.length * corners.count * 3)
  const colors = new Float32Array(positions.length)
  const value = new THREE.Color()

  buildings.forEach(({ position: [x, y, z], scale, color: own }, i) => {
    value.set(color ?? own)
    for (let corner = 0; corner < corners.count; corner++) {
      const offset = (i * corners.count + corner) * 3
      positions[offset] = x + corners.getX(corner) * scale[0]
      positions[offset + 1] = y + corners.getY(corner) * scale[1]
      positions[offset + 2] = z + corners.getZ(corner) * scale[2]
      value.toArray(colors, offset)
    }
  })
  edges.dispose()

  const lines = new THREE.BufferGeometry()
  lines.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  lines.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return lines
}
