/**
 * The leaf clusters of a tree, found the same way the garden grows the tree. The interior and
 * the flight to a method need to know where each method's cluster is; both ask here, so that
 * they and the garden cannot disagree.
 */

import { getMethodCount } from '../../components/buildings/floorBandUtils'
import { relativeId } from '../../layout/engines/layoutKeys'
import { seededRandom } from '../../layout/seededRandom'
import { growPlant, type Clump, type PlantSize } from './treeGeometry'
import type { IVMNode } from '../../../../shared/types'

/**
 * A tree has one clump of leaves for each method, and at least one. What the class says of
 * itself counts first, as it always did: a tree must not change when the method nodes arrive.
 */
export function plantMethodCount(node: IVMNode, methods: { length: number } | undefined): number {
  return getMethodCount(node) || (methods?.length ?? 0)
}

/**
 * The clumps of a tree in the order of the methods: the first is the lowest. The trunk does not
 * change where the clumps are, so any kind of tree gives the same ones.
 */
export function methodClumps(
  node: IVMNode,
  size: PlantSize,
  methodCount: number,
  rootPath: string
): Clump[] {
  return growPlant('tree', size, methodCount, seededRandom(relativeId(node.id, rootPath))).clumps
}
