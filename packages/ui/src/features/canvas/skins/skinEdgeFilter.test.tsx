/**
 * The edge filter in the real scene: every skin in the registry must leave out a kind of edge
 * that is switched off, and draw it again when it is switched on.
 */

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot } from '@react-three/fiber'
import * as THREE from 'three'
import { useCanvasStore } from '../store'
import { useEdgeFilterStore } from '../edgeFilterStore'
import { edgeKind, type EdgeKind } from '../edgeFilter'
import { useCityLayout } from '../layouts/city/useCityLayout'
import { conformanceGraph, createGraph, toParseResult } from './conformanceFixtures'
import { countCorners, drawIn, renderer } from './conformanceHarness'
import { skins } from './index'
import type { SceneSkin } from './types'
import type { IVMGraph } from '../../../shared/types'

extend(THREE as unknown as Parameters<typeof extend>[0])

// Both need a real browser: Text a font worker, Html a page around the canvas
vi.mock('@react-three/drei', async (importActual) => ({
  ...(await importActual<typeof import('@react-three/drei')>()),
  Text: () => <group name="text" />,
  Html: () => <group name="html" />,
}))

const store = () => useCanvasStore.getState()
const toggleKind = (kind: EdgeKind) => useEdgeFilterStore.getState().toggleKind(kind)

let root: ReconcilerRoot<HTMLCanvasElement>

/** Both edge layers of the skin, with the graph the layout was made from */
function Edges({ skin }: { skin: SceneSkin }) {
  const { graph } = useCityLayout()
  return (
    <>
      <skin.Overhead graph={graph} />
      <skin.Underground graph={graph} />
    </>
  )
}

async function corners(skin: SceneSkin): Promise<number> {
  const { scene } = await drawIn(root, <Edges skin={skin} />)
  return countCorners(scene)
}

async function cornersOf(skin: SceneSkin, graph: IVMGraph): Promise<number> {
  await act(async () => store().setParseResult(toParseResult(graph)))
  return corners(skin)
}

describe.each(Object.values(skins))('edge filter: $id', (skin) => {
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    store().reset()
    useEdgeFilterStore.getState().resetFilter()
    store().setLodLevel(4)
    store().setCameraPosition({ x: 0, y: 5, z: 0 })
    store().toggleUndergroundVisible()
    store().toggleExternalPipes()
    root = createRoot(document.createElement('canvas'))
    await root.configure({
      gl: renderer,
      frameloop: 'never',
      size: { width: 100, height: 100, top: 0, left: 0 },
    })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    useEdgeFilterStore.getState().resetFilter()
    store().clearWorkspaceData()
    store().reset()
    vi.unstubAllGlobals()
  })

  it.each(['calls', 'imports', 'inheritance'] as const)(
    'draws no edge of the %s kind while it is off, and all again when it is on',
    async (kind) => {
      const { nodes, edges } = conformanceGraph
      const others = createGraph(
        nodes,
        edges.filter((edge) => edgeKind(edge.type) !== kind)
      )
      const withoutKind = await cornersOf(skin, others)
      const all = await cornersOf(skin, conformanceGraph)
      expect(withoutKind).toBeLessThan(all)

      const { layoutPositions, camera } = store()
      act(() => toggleKind(kind))
      expect(await corners(skin)).toBe(withoutKind)
      expect(store().layoutPositions).toBe(layoutPositions)
      expect(store().camera).toBe(camera)

      act(() => toggleKind(kind))
      expect(await corners(skin)).toBe(all)
    }
  )
})
