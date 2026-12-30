/**
 * What a selected method does to the city (review of 13-14): the city is laid out without
 * methods, so the dimming and the connections must follow the class that holds the method.
 * The method itself stays the selected node.
 */

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import * as THREE from 'three'
import { SemanticTier } from '@diagram-builder/core'
import { useCanvasStore } from '../store'
import { CityView } from '../layouts/city/CityView'
import { interiorNodes, toRealisticParseResult } from '../interior/interiorFixtures'
import { useMembrane } from '../interior/membraneStore'
import { createGraph } from './conformanceFixtures'
import { drawIn, renderer } from './conformanceHarness'
import { skins } from './index'
import type { SceneSkin } from './types'
import type { IVMEdge } from '../../../shared/types'

extend(THREE as unknown as Parameters<typeof extend>[0])

vi.mock('@react-three/drei', async (importActual) => ({
  ...(await importActual<typeof import('@react-three/drei')>()),
  Text: () => <group name="text" />,
  Html: () => <group name="html" />,
}))

const store = () => useCanvasStore.getState()

/** Not a call: a real call never starts at a class, and calls have a highlight of their own */
const link: IVMEdge = {
  id: 'Trio--composes--Single',
  source: 'Trio',
  target: 'Single',
  type: 'composes',
  lod: SemanticTier.Symbol,
  metadata: {},
}
const graph = createGraph(interiorNodes, [link])

let root: ReconcilerRoot<HTMLCanvasElement>
let r3f: RootStore
let scene: THREE.Scene
let time = 1

/** How faint each thing in the scene is, as the multiset of its materials' opacities */
function opacities(): string[] {
  const found: string[] = []
  scene.traverseVisible((object) => {
    const { material } = object as Partial<THREE.Mesh>
    if (!material || Array.isArray(material)) return
    if (object.type === 'Mesh' || object.type === 'InstancedMesh') {
      found.push(material.opacity.toFixed(2))
    }
  })
  return found.sort()
}

async function drawWithSelection(id: string | null) {
  act(() => store().selectNode(id))
  await act(async () => {
    for (let i = 0; i < 4; i++) r3f.getState().advance(time++)
  })
  return opacities()
}

describe.each(Object.values(skins))('a selected method: $id', (skin: SceneSkin) => {
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    time = 1
    store().reset()
    useMembrane.getState().clear()
    store().setActiveSkin(skin.id)
    store().setCameraPosition({ x: 0, y: 300, z: 0 })
    root = createRoot(document.createElement('canvas'))
    await root.configure({
      gl: renderer,
      frameloop: 'never',
      size: { width: 100, height: 100, top: 0, left: 0 },
    })
    await act(async () => store().setParseResult(toRealisticParseResult(graph)))
    const drawn = await drawIn(root, <CityView />)
    r3f = drawn.r3f
    scene = drawn.scene
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    store().clearWorkspaceData()
    store().reset()
    useMembrane.getState().clear()
    vi.unstubAllGlobals()
  })

  it('dims the city as when its class is selected, and keeps the class and its neighbour', async () => {
    const byClass = await drawWithSelection('Trio')
    expect(byClass).toContain('0.15')
    expect(byClass).toContain('1.00')
    const byMethod = await drawWithSelection('Trio.open')
    expect(byMethod).toEqual(byClass)
    expect(store().selectedNodeId).toBe('Trio.open')
  })

  it('still shows the interior of its class, and the walls fade for the camera inside', async () => {
    const outside = (await drawWithSelection('Trio.open')).length
    const { min, max } = store().envelopes.byId.get('Trio')!
    act(() =>
      store().setCameraPosition({
        x: (min.x + max.x) / 2,
        y: (min.y + max.y) / 2,
        z: (min.z + max.z) / 2,
      })
    )
    const inside = await drawWithSelection('Trio.open')
    expect(useMembrane.getState().shown.has('Trio')).toBe(true)
    expect(inside.length).toBeGreaterThan(outside)
    // The class is the focus, so its walls are not dimmed to the faint level on top of the fade
    expect(inside.filter((opacity) => opacity === '0.15').length).toBeLessThan(inside.length)
  })

  it('leaves everything as it was when nothing is selected', async () => {
    const none = await drawWithSelection(null)
    expect(none).not.toContain('0.15')
  })
})
