/**
 * A selected method makes the building of its class glow as when the class is selected (14-6,
 * AC-11), in both skins, for each kind of class, at LOD 2 and at LOD 4 (where the layout graph
 * is a view around the selection). The method stays the selected node.
 */

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import * as THREE from 'three'
import { SemanticTier } from '@diagram-builder/core'
import { useCanvasStore } from '../store'
import { CityView } from '../layouts/city/CityView'
import { classWithMethods, toRealisticParseResult } from '../interior/interiorFixtures'
import { useMembrane } from '../interior/membraneStore'
import { createGraph } from './conformanceFixtures'
import { drawIn, renderer } from './conformanceHarness'
import { skins } from './index'
import type { SceneSkin } from './types'
import type { IVMEdge, IVMNode } from '../../../shared/types'

extend(THREE as unknown as Parameters<typeof extend>[0])

vi.mock('@react-three/drei', async (importActual) => ({
  ...(await importActual<typeof import('@react-three/drei')>()),
  Text: () => <group name="text" />,
  Html: () => <group name="html" />,
}))

const store = () => useCanvasStore.getState()

const file: IVMNode = {
  id: 'file',
  type: 'file',
  lod: SemanticTier.File,
  position: { x: 0, y: 0, z: 0 },
  metadata: { label: 'file', path: 'src/area/shapes.ts', complexity: 3, properties: {} },
}
const abstractClass = classWithMethods('Abstract', [{ name: 'draft' }, { name: 'sealed' }])
abstractClass[0]!.metadata.properties = { methodCount: 2, isAbstract: true }
const extendsEdge: IVMEdge = {
  id: 'Derived--extends--Base',
  source: 'Derived',
  target: 'Base',
  type: 'extends',
  lod: SemanticTier.Symbol,
  metadata: {},
}
const graph = createGraph(
  [
    file,
    ...classWithMethods('Plain', [{ name: 'open' }, { name: 'hidden', visibility: 'private' }]),
    ...classWithMethods('Base', [{ name: 'root' }, { name: 'shared', visibility: 'protected' }]),
    ...classWithMethods('Derived', [{ name: 'leaf' }]),
    ...abstractClass,
  ],
  [extendsEdge]
)

const KINDS = [
  ['class', 'Plain', 'Plain.open'],
  ['base class', 'Base', 'Base.root'],
  ['abstract class', 'Abstract', 'Abstract.draft'],
] as const

let root: ReconcilerRoot<HTMLCanvasElement>
let r3f: RootStore
let scene: THREE.Scene
let time = 1

/** The emissive look and opacity of everything that glows, sorted */
function looks(): string[] {
  const found: string[] = []
  scene.traverseVisible((object) => {
    const { material } = object as Partial<THREE.Mesh>
    if (!(material instanceof THREE.MeshStandardMaterial)) return
    const { emissive, emissiveIntensity, opacity } = material
    found.push(
      `${new THREE.Color(emissive).getHexString()}@${emissiveIntensity.toFixed(2)}/${opacity.toFixed(2)}`
    )
  })
  return found.sort()
}

async function drawWithSelection(id: string | null) {
  act(() => store().selectNode(id))
  await act(async () => {
    for (let i = 0; i < 4; i++) r3f.getState().advance(time++)
  })
  return looks()
}

describe.each(Object.values(skins))('the glow of a selected method: $id', (skin: SceneSkin) => {
  describe.each([2, 4])('at LOD %i', (lod) => {
    beforeEach(async () => {
      vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
      time = 1
      store().reset()
      useMembrane.getState().clear()
      store().setActiveSkin(skin.id)
      store().setCameraPosition({ x: 0, y: 300, z: 0 })
      // The camera would set the level again on every frame
      store().setLodManualOverride(true)
      store().setLodLevel(lod)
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

    it.each(KINDS)('lights the %s as when the class is selected', async (_kind, cls, method) => {
      const none = await drawWithSelection(null)
      expect(store().lodLevel).toBe(lod)
      const byClass = await drawWithSelection(cls)
      expect(byClass).not.toEqual(none)
      const byMethod = await drawWithSelection(method)
      expect(byMethod).toEqual(byClass)
      expect(store().selectedNodeId).toBe(method)
    })
  })
})
