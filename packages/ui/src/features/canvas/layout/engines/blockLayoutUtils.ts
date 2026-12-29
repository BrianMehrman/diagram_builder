import type { IVMNode, Position3D } from '../../../../shared/types'
import { BUILDING_WIDTH, BUILDING_Y_OFFSET } from '../../views/heightUtils'
import { compareKeys } from './layoutKeys'

/** Up to this many children a plot has the size it always had, so stored cities stay as they are */
const MAX_CROWDED_CHILDREN = 100
/** Above it each child gets a cell this wide: a building of the usual width and a gap */
const ROOMY_CELL = BUILDING_WIDTH + 0.5
/** Width of the largest plot. A larger one would make the ring of its folder very wide. */
const MAX_FOOTPRINT = 130
/** As many children as the largest plot has cells for: 52 by 52 */
export const MAX_DRAWN_CHILDREN = Math.floor(MAX_FOOTPRINT / ROOMY_CELL) ** 2

/**
 * Calculate the footprint (width x depth) of a file block based on child count and types.
 *
 * Classes and interfaces weight 1.5x, all other types weight 1.0x.
 * Footprint formula: clamp(ceil(sqrt(weightedCount)) * 2 + 2, 4, 20)
 * With more than 100 children the grid of `placeChildrenInGrid` gets cells of 2.5, up to 130.
 */
export function calculateBlockFootprint(
  childCount: number,
  childTypes: IVMNode['type'][]
): { width: number; depth: number } {
  if (childCount === 0) {
    return { width: 4, depth: 4 }
  }

  if (childCount > MAX_CROWDED_CHILDREN) {
    const roomy = Math.min(MAX_FOOTPRINT, Math.ceil(Math.sqrt(childCount)) * ROOMY_CELL)
    return { width: roomy, depth: roomy }
  }

  let weightedCount = 0
  for (const t of childTypes) {
    weightedCount += t === 'class' || t === 'interface' ? 1.5 : 1.0
  }

  const size = Math.min(20, Math.max(4, Math.ceil(Math.sqrt(weightedCount)) * 2 + 2))
  return { width: size, depth: size }
}

/**
 * The children that are drawn, and those that a file has too many of. Constants are left out
 * before anything else; of equal ones the last by ID.
 */
export function chooseDrawnChildren(children: IVMNode[]): { drawn: IVMNode[]; hidden: IVMNode[] } {
  if (children.length <= MAX_DRAWN_CHILDREN) return { drawn: children, hidden: [] }
  const isConstant = ({ type }: IVMNode) => (type === 'variable' ? 1 : 0)
  const sorted = [...children].sort(
    (a, b) => isConstant(a) - isConstant(b) || compareKeys(a.id, b.id)
  )
  return {
    drawn: sorted.slice(0, MAX_DRAWN_CHILDREN),
    hidden: sorted.slice(MAX_DRAWN_CHILDREN),
  }
}

/**
 * Place child nodes in a grid within the block's footprint.
 *
 * Grid dimensions: ceil(sqrt(n)) x ceil(sqrt(n)).
 * Children are sorted by ID for deterministic output.
 * Each child's localPosition is relative to the block center, within footprint bounds.
 */
export function placeChildrenInGrid(
  children: IVMNode[],
  footprint: { width: number; depth: number }
): { nodeId: string; localPosition: Position3D }[] {
  if (children.length === 0) return []

  const sorted = [...children].sort((a, b) => compareKeys(a.id, b.id))
  const gridSize = Math.ceil(Math.sqrt(sorted.length))

  const cellW = footprint.width / gridSize
  const cellD = footprint.depth / gridSize

  return sorted.map((child, i) => {
    const col = i % gridSize
    const row = Math.floor(i / gridSize)

    // Position relative to block center
    const localX = (col + 0.5) * cellW - footprint.width / 2
    const localZ = (row + 0.5) * cellD - footprint.depth / 2

    return {
      nodeId: child.id,
      localPosition: { x: localX, y: BUILDING_Y_OFFSET, z: localZ },
    }
  })
}

/**
 * Build file-block hierarchy by separating file nodes from their child nodes.
 *
 * Walks parentId chains with a visited set to detect cycles. When the chain reaches no file,
 * the node belongs to the file with the same path: imports made before story 13-17 have no
 * parentId on classes and functions.
 * Orphans are nodes that no file can be found for.
 */
export function buildFileBlockHierarchy(nodes: IVMNode[]): {
  fileBlocks: Map<string, IVMNode[]>
  orphans: IVMNode[]
  cycleBreaks: string[]
} {
  const fileBlocks = new Map<string, IVMNode[]>()
  const orphans: IVMNode[] = []
  const cycleBreaks: string[] = []

  // Index all nodes by ID
  const nodeMap = new Map<string, IVMNode>()
  for (const node of nodes) {
    nodeMap.set(node.id, node)
  }

  // Identify file nodes
  const fileNodeIds = new Set<string>()
  const fileIdByPath = new Map<string, string>()
  for (const node of nodes) {
    if (node.type === 'file') {
      fileNodeIds.add(node.id)
      fileIdByPath.set(node.metadata.path, node.id)
      // Initialize empty children arrays for all file nodes
      if (!fileBlocks.has(node.id)) {
        fileBlocks.set(node.id, [])
      }
    }
  }

  // Assign non-file nodes to their parent file blocks
  for (const node of nodes) {
    if (node.type === 'file') continue

    // Walk parentId chain to find the owning file node
    const visited = new Set<string>()
    let currentId: string | undefined = node.parentId
    let foundFileId: string | undefined

    while (currentId) {
      if (visited.has(currentId)) {
        // Cycle detected
        cycleBreaks.push(node.id)
        break
      }
      visited.add(currentId)

      if (fileNodeIds.has(currentId)) {
        foundFileId = currentId
        break
      }

      const parent = nodeMap.get(currentId)
      currentId = parent?.parentId
    }

    foundFileId ??= fileIdByPath.get(node.metadata.path)
    const fileBlock = foundFileId === undefined ? undefined : fileBlocks.get(foundFileId)
    ;(fileBlock ?? orphans).push(node)
  }

  return { fileBlocks, orphans, cycleBreaks }
}
