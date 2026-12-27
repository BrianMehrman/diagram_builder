import { beforeEach, describe, expect, it } from 'vitest'
import { useCanvasStore } from './store'
import { conformanceGraph, createGraph, toParseResult } from './skins/conformanceFixtures'
import type { CityPlacement } from './layout/placementMemory'

const store = () => useCanvasStore.getState()
const first = toParseResult(conformanceGraph)
const groupOf = (result: typeof first) => result.hierarchy.root.children[0]!.id

/** Another codebase: none of the ids of the first one */
const other = toParseResult(
  createGraph(
    conformanceGraph.nodes.map((node) => ({
      ...node,
      id: `other/${node.id}`,
      ...(node.parentId && { parentId: `other/${node.parentId}` }),
      metadata: { ...node.metadata, path: `other/${node.metadata.path}` },
    })),
    []
  )
)

function pointAt(id: string) {
  store().selectNode(id)
  store().setHoveredNode(id)
  store().setHighlightedNode(id)
  store().setNearestNodeId(id)
  store().requestFlyToNode(id)
}

const pointedAt = () => [
  store().selectedNodeId,
  store().hoveredNodeId,
  store().highlightedNodeId,
  store().nearestNodeId,
  store().pendingFlyToNodeId,
]

describe('opening a graph', () => {
  beforeEach(() => {
    store().clearWorkspaceData()
    store().reset()
    store().setParseResult(first)
  })

  it('lets go of nodes and of the folder that the new graph does not have', () => {
    pointAt('ClassB')
    store().setFocusedGroupId(groupOf(first))
    store().setParseResult(other)
    expect(pointedAt()).toEqual([null, null, null, null, null])
    expect(store().focusedGroupId).toBeNull()
  })

  it('keeps nodes and the folder that the new graph still has', () => {
    pointAt('ClassB')
    store().setFocusedGroupId(groupOf(first))
    store().setParseResult(toParseResult(conformanceGraph))
    expect(pointedAt()).toEqual(['ClassB', 'ClassB', 'ClassB', 'ClassB', 'ClassB'])
    expect(store().focusedGroupId).toBe(groupOf(first))
  })
})

describe('the placement of a graph', () => {
  const stored: CityPlacement = {
    repositoryId: 'repo-1',
    memory: { version: 1 } as unknown as CityPlacement['memory'],
    isOwn: true,
  }
  const notStoredYet = (repositoryId: string): CityPlacement => ({
    repositoryId,
    memory: null,
    isOwn: false,
  })

  beforeEach(() => store().clearWorkspaceData())

  it('stays the stored one when an answer from before it was stored comes late', () => {
    store().setPlacement(stored)
    store().setParseResult(first, notStoredYet('repo-1'))
    expect(store().placement).toBe(stored)
  })

  it('is the new one for another codebase', () => {
    store().setPlacement(stored)
    store().setParseResult(first, notStoredYet('repo-2'))
    expect(store().placement).toEqual(notStoredYet('repo-2'))
  })
})
