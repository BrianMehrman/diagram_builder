/**
 * What a large city costs to draw, in every skin.
 *
 * Each visible mesh, line or sprite is at least one draw call, and draw calls are what limits the
 * frame rate. Counted in the real scene with only the graphics card replaced, so it takes
 * milliseconds and does not depend on the machine. Frame rate itself: `npm run perf`.
 */

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import * as THREE from 'three'
import type { IVMNode, Position3D } from '../../../shared/types'
import { useEdgeFilterStore } from '../edgeFilterStore'
import { useMembrane } from '../interior/membraneStore'
import { MAX_INTERIORS } from '../interior/interiorSelection'
import { classWithMethods, toRealisticParseResult } from '../interior/interiorFixtures'
import { CityView } from '../layouts/city/CityView'
import { useCanvasStore } from '../store'
import { createGraph } from './conformanceFixtures'
import { drawIn, renderer } from './conformanceHarness'
import { crossFolderCalls } from './farCallFixtures'
import { skins } from './index'

extend(THREE as unknown as Parameters<typeof extend>[0])

vi.mock('@react-three/drei', async (importActual) => ({
  ...(await importActual<typeof import('@react-three/drei')>()),
  Text: () => <group name="text" />,
  Html: () => <group name="html" />,
}))

const store = () => useCanvasStore.getState()

const node = (id: string, type: IVMNode['type'], path: string, parentId?: string): IVMNode => ({
  id,
  type,
  lod: type === 'file' ? 3 : 4,
  position: { x: 0, y: 0, z: 0 },
  ...(parentId !== undefined && { parentId }),
  metadata: { label: id, path, properties: { testCoverage: 60 } },
})

/** 2,403 nodes: 303 files in 20 folders, most with 7 things inside */
const largeCity = () => {
  const top = ['index.ts', 'vite.config.ts', 'README.ts'].map((p, i) => node(`top-${i}`, 'file', p))
  const files = Array.from({ length: 300 }, (_, i) =>
    node(`file-${i}`, 'file', `src/area-${i % 20}/file-${i}.ts`)
  )
  const kinds = ['function', 'function', 'function', 'function', 'interface', 'enum', 'variable']
  const inside = files.flatMap((file, i) =>
    kinds.map((kind, j) =>
      node(`${kind}-${i}-${j}`, kind as IVMNode['type'], file.metadata.path, file.id)
    )
  )
  return [...top, ...files, ...inside]
}

const methods = (count: number) => Array.from({ length: count }, (_, i) => ({ name: `m${i}` }))

/** 40 files with two classes of 12 methods each */
const manyClasses = () =>
  Array.from({ length: 40 }, (_, i) => i).flatMap((i) => {
    const path = `src/area-${i % 8}/file-${i}.ts`
    return [
      node(`file-${i}`, 'file', path),
      ...[0, 1].flatMap((j) => classWithMethods(`Class-${i}-${j}`, methods(12), `file-${i}`, path)),
    ]
  })

const hugeClass = () => [
  node('file', 'file', 'src/generated.ts'),
  ...classWithMethods('Huge', methods(1000), 'file', 'src/generated.ts'),
]

describe.each(Object.values(skins))('draw budget: $id', (skin) => {
  let root: ReconcilerRoot<HTMLCanvasElement>
  let scene: THREE.Scene
  let r3f: RootStore
  let time = 1
  let complaints: ReturnType<typeof vi.spyOn>

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    complaints = vi.spyOn(console, 'error')
    store().reset()
    useEdgeFilterStore.getState().resetFilter()
    useMembrane.getState().clear()
    store().setActiveSkin(skin.id)
    root = createRoot(document.createElement('canvas'))
    await root.configure({
      gl: renderer,
      frameloop: 'never',
      size: { width: 1280, height: 720, top: 0, left: 0 },
    })
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    store().clearWorkspaceData()
    store().reset()
    useMembrane.getState().clear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  const frames = () =>
    act(async () => {
      for (let i = 0; i < 6; i++) r3f.getState().advance(time++)
    })
  const show = async (nodes: IVMNode[], graph = createGraph(nodes, [])) => {
    await act(async () => store().setParseResult(toRealisticParseResult(graph)))
    const drawn = await drawIn(root, <CityView />)
    scene = drawn.scene
    r3f = drawn.r3f
    await frames()
  }
  const standAt = async (position: Position3D) => {
    act(() => store().setCameraPosition(position))
    await frames()
  }
  /** Things the graphics card is told to draw. Labels are not counted. */
  const drawn = () => {
    let count = 0
    scene.traverseVisible((object) => {
      const { isMesh, isLine, isPoints, isSprite, material } = object as THREE.Mesh & {
        isLine?: boolean
        isPoints?: boolean
        isSprite?: boolean
      }
      if (!isMesh && !isLine && !isPoints && !isSprite) return
      if (object instanceof THREE.InstancedMesh && object.count === 0) return
      count += Array.isArray(material) ? material.length : 1
    })
    return count
  }

  it('draws 2,403 nodes with about a hundred things, and React has nothing to say', async () => {
    await show(largeCity())
    expect(store().layoutPositions.size).toBeGreaterThanOrEqual(2403)
    expect(drawn()).toBeGreaterThan(5)
    expect(drawn()).toBeLessThan(150)
    expect(complaints.mock.calls).toEqual([])
  })

  it('adds next to nothing for Lighting on every node', async () => {
    await show(largeCity())
    const before = drawn()
    act(() => store().toggleAtmosphereOverlay('lighting'))
    await frames()
    expect(drawn()).toBeGreaterThan(before)
    expect(drawn()).toBeLessThanOrEqual(before + 5)
  })

  it('adds a bounded number of things for the calls a narrow filter shows from far', async () => {
    act(() => {
      store().setLodManualOverride(true)
      store().setLodLevel(2)
    })
    const graph = crossFolderCalls(100)
    await show(graph.nodes, graph)
    const before = drawn()
    act(() => useEdgeFilterStore.getState().setPath('src/a'))
    await frames()
    expect(drawn()).toBeGreaterThan(before)
    expect(drawn()).toBeLessThanOrEqual(before + 300)
  })

  it('draws the inside of the nearest classes only, also in x-ray', async () => {
    await show(manyClasses())
    const { min, max } = store().envelopes.byId.get('Class-20-0')!
    await standAt({ x: (min.x + max.x) / 2, y: 2, z: max.z + 2 })
    expect(useMembrane.getState().shown.size).toBeGreaterThan(0)
    expect(drawn()).toBeLessThan(300)
    act(() => store().toggleXRay())
    await frames()
    expect(useMembrane.getState().shown.size).toBeLessThanOrEqual(MAX_INTERIORS)
    expect(drawn()).toBeLessThan(600)
  })

  it('draws a class of 1,000 methods with a bounded number of things', async () => {
    await show(hugeClass())
    const far = drawn()
    const { min, max } = store().envelopes.byId.get('Huge')!
    await standAt({
      x: (min.x + max.x) / 2,
      y: skin.id === 'gardener' ? (max.y - min.y) * 0.38 : 5,
      z: max.z + 1,
    })
    expect(drawn()).toBeGreaterThan(far)
    expect(drawn()).toBeLessThan(300)
  })
})
