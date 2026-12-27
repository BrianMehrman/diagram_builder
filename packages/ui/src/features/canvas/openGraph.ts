/**
 * What the canvas keeps when a graph is opened
 *
 * The page can open the same graph again, or another codebase of the workspace. What pointed at
 * a node goes on only when the new graph has that node: a selection of something that is not
 * there would dim the whole city.
 */

import type { GroupNode, ParseResult } from '@diagram-builder/core'
import type { CityPlacement } from './layout/placementMemory'

interface PointedAt {
  selectedNodeId: string | null
  hoveredNodeId: string | null
  highlightedNodeId: string | null
  nearestNodeId: string | null
  pendingFlyToNodeId: string | null
  focusedGroupId: string | null
}

export const NO_POINTERS: PointedAt = {
  selectedNodeId: null,
  hoveredNodeId: null,
  highlightedNodeId: null,
  nearestNodeId: null,
  pendingFlyToNodeId: null,
  focusedGroupId: null,
}

const hasGroup = (group: GroupNode, id: string): boolean =>
  group.id === id || group.children.some((child) => hasGroup(child, id))

/** The same pointers, without those to a node or folder that the graph does not have */
export function pointersInto(result: ParseResult, state: PointedAt): PointedAt {
  const ids = new Set(result.graph.nodes.map((node) => node.id))
  const known = (id: string | null) => (id !== null && ids.has(id) ? id : null)
  const { focusedGroupId } = state
  return {
    selectedNodeId: known(state.selectedNodeId),
    hoveredNodeId: known(state.hoveredNodeId),
    highlightedNodeId: known(state.highlightedNodeId),
    nearestNodeId: known(state.nearestNodeId),
    pendingFlyToNodeId: known(state.pendingFlyToNodeId),
    focusedGroupId:
      focusedGroupId !== null && hasGroup(result.hierarchy.root, focusedGroupId)
        ? focusedGroupId
        : null,
  }
}

/**
 * The placement to go on with. An answer from before the city was stored can come after it was:
 * it must not take the stored city away, as the page saves only once.
 */
export function latestPlacement(
  current: CityPlacement | null,
  loaded: CityPlacement | null
): CityPlacement | null {
  const isOutdated =
    current?.isOwn === true &&
    loaded?.isOwn === false &&
    loaded.repositoryId === current.repositoryId
  return isOutdated ? current : loaded
}
