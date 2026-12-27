/**
 * Every skin in the registry must pass this suite.
 *
 * It runs the real react-three-fiber (only the graphics card is replaced) and counts the
 * corners of everything in the 3D scene. A node or edge counts as drawn when the scene gets
 * smaller without it. That works for any skin, however it groups its geometry.
 */

import { act, Component, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import * as THREE from 'three'
import { useCanvasStore } from '../store'
import { CityView } from '../layouts/city/CityView'
import { useCityLayout } from '../layouts/city/useCityLayout'
import {
  conformanceGraph,
  createGraph,
  EDGES,
  emptyGraph,
  NODE_OF_KIND,
  toParseResult,
} from './conformanceFixtures'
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

const renderer = {
  render: () => {},
  setSize: () => {},
  setPixelRatio: () => {},
  shadowMap: {},
  xr: { addEventListener: () => {}, removeEventListener: () => {} },
} as unknown as THREE.WebGLRenderer

type Handler = 'onClick' | 'onDoubleClick'
/** The handlers react-three-fiber keeps with an object */
const handlersOf = (object: THREE.Object3D) =>
  (
    object as unknown as {
      __r3f?: { handlers: Partial<Record<Handler, (event: object) => void>> }
    }
  ).__r3f?.handlers

type LayerName = 'Structures' | 'Overhead' | 'Underground' | 'Atmosphere'
const LAYERS: LayerName[] = ['Structures', 'Overhead', 'Underground', 'Atmosphere']

const store = () => useCanvasStore.getState()

/** Keeps the first error a skin throws while drawing */
class Catch extends Component<{ onError: (error: Error) => void; children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error) {
    this.props.onError(error)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

let root: ReconcilerRoot<HTMLCanvasElement>
/** The camera the scene is seen with */
let camera: THREE.Camera

/** Draws the element and returns the scene. Fails the test if drawing it throws. */
async function draw(element: ReactNode): Promise<THREE.Scene> {
  const errors: Error[] = []
  let r3f: RootStore | undefined
  await act(async () => {
    r3f = root.render(<Catch onError={(error) => errors.push(error)}>{element}</Catch>)
  })
  // Labels and animations wait for the first frame
  await act(async () => r3f?.getState().advance(1))
  if (errors[0]) throw errors[0]
  camera = r3f!.getState().camera
  return r3f!.getState().scene
}

/** Wide lines leave `instanceCount` at Infinity: then the graphics card draws what there is */
function countInstances(geometry: THREE.InstancedBufferGeometry): number {
  const available = Object.values(geometry.attributes).flatMap((attribute) => {
    if (attribute instanceof THREE.InstancedBufferAttribute) return [attribute.count]
    const isInstanced =
      attribute instanceof THREE.InterleavedBufferAttribute &&
      attribute.data instanceof THREE.InstancedInterleavedBuffer
    return isInstanced ? [attribute.count] : []
  })
  return Math.min(geometry.instanceCount, ...available)
}

/** Corners of all visible geometry. Text is not counted. */
function countCorners(scene: THREE.Scene): number {
  let corners = 0
  scene.traverseVisible((object) => {
    const { geometry } = object as Partial<THREE.Mesh>
    if (!geometry) return
    const copies =
      object instanceof THREE.InstancedMesh
        ? object.count
        : geometry instanceof THREE.InstancedBufferGeometry
          ? countInstances(geometry)
          : 1
    corners += (geometry.getAttribute('position')?.count ?? 0) * copies
  })
  return corners
}

/** The layer as CityView draws it: with the graph the layout was made from */
function Layer({ skin, name }: { skin: SceneSkin; name: LayerName }) {
  const { graph } = useCityLayout()
  const Slot = skin[name]
  return <Slot graph={graph} />
}

/**
 * Everything the indicators may change: the geometry and colors of structures and atmosphere.
 * A skin is free to add something, or to change how a structure looks.
 */
async function appearanceOf(skin: SceneSkin, graph: IVMGraph): Promise<string> {
  await act(async () => store().setParseResult(toParseResult(graph)))
  const scene = await draw(
    <>
      <Layer skin={skin} name="Structures" />
      <Layer skin={skin} name="Atmosphere" />
    </>
  )
  const colors: string[] = []
  scene.traverseVisible((object) => {
    if (object instanceof THREE.InstancedMesh && object.instanceColor) {
      colors.push(Array.from(object.instanceColor.array, (value) => value.toFixed(3)).join())
    }
    if (object instanceof THREE.Sprite) colors.push('sprite')
  })
  return JSON.stringify([countCorners(scene), colors])
}

async function cornersOf(skin: SceneSkin, name: LayerName, graph: IVMGraph): Promise<number> {
  await act(async () => store().setParseResult(toParseResult(graph)))
  return countCorners(await draw(<Layer skin={skin} name={name} />))
}

const { nodes, edges } = conformanceGraph
const withoutNode = (id: string) =>
  createGraph(
    nodes.filter((node) => node.id !== id),
    edges
  )
const withoutEdge = (id: string) =>
  createGraph(
    nodes,
    edges.filter((edge) => edge.id !== id)
  )

describe.each(Object.values(skins))('skin conformance: $id', (skin) => {
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    // Close by, with every layer and indicator on, so nothing is left out for being far or off
    store().reset()
    store().setLodLevel(4)
    store().setCameraPosition({ x: 0, y: 5, z: 0 })
    store().toggleUndergroundVisible()
    store().toggleExternalPipes()
    for (const key of ['cranes', 'smog', 'lighting', 'deprecated'] as const) {
      store().toggleAtmosphereOverlay(key)
    }

    root = createRoot(document.createElement('canvas'))
    await root.configure({
      gl: renderer,
      frameloop: 'never',
      size: { width: 100, height: 100, top: 0, left: 0 },
    })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    store().clearWorkspaceData()
    store().reset()
    vi.unstubAllGlobals()
  })

  describe('structures', () => {
    it.each(Object.entries(NODE_OF_KIND))('draws a node of kind %s', async (_kind, id) => {
      const all = await cornersOf(skin, 'Structures', conformanceGraph)
      expect(await cornersOf(skin, 'Structures', withoutNode(id))).toBeLessThan(all)
    })
  })

  describe('overhead', () => {
    it('draws a call', async () => {
      const all = await cornersOf(skin, 'Overhead', conformanceGraph)
      expect(await cornersOf(skin, 'Overhead', withoutEdge(EDGES.call.id))).toBeLessThan(all)
    })

    it('draws nothing when the cross-district edges are off', async () => {
      store().toggleEdgeTierVisibility('crossDistrict')
      expect(await cornersOf(skin, 'Overhead', conformanceGraph)).toBe(0)
    })
  })

  describe('underground', () => {
    it.each(['import', 'extends', 'implements', 'external import'] as const)(
      'draws an edge: %s',
      async (kind) => {
        const all = await cornersOf(skin, 'Underground', conformanceGraph)
        expect(await cornersOf(skin, 'Underground', withoutEdge(EDGES[kind].id))).toBeLessThan(all)
      }
    )

    it.each(['extends', 'implements'] as const)(
      'does not draw an edge when inheritance is off: %s',
      async (kind) => {
        store().toggleEdgeTierVisibility('inheritance')
        const all = await cornersOf(skin, 'Underground', conformanceGraph)
        expect(await cornersOf(skin, 'Underground', withoutEdge(EDGES[kind].id))).toBe(all)
      }
    )

    it('draws nothing when the underground layer is off', async () => {
      store().toggleUndergroundVisible()
      expect(await cornersOf(skin, 'Underground', conformanceGraph)).toBe(0)
    })
  })

  describe('atmosphere', () => {
    // Not one by one: a skin may show an indicator as a color of its structures
    it('draws something when all indicators are on', async () => {
      expect(await cornersOf(skin, 'Atmosphere', conformanceGraph)).toBeGreaterThan(0)
    })

    it('draws nothing when all indicators are off', async () => {
      for (const key of ['cranes', 'smog', 'lighting', 'deprecated'] as const) {
        store().toggleAtmosphereOverlay(key)
      }
      expect(await cornersOf(skin, 'Atmosphere', conformanceGraph)).toBe(0)
    })
  })

  describe('each indicator', () => {
    const KEYS = ['cranes', 'smog', 'lighting', 'deprecated'] as const
    const plain = createGraph(
      nodes.map((node) => {
        const metadata = { ...node.metadata }
        delete metadata.complexity
        const { isAbstract, isExternal } = metadata.properties ?? {}
        const properties = { ...(isAbstract && { isAbstract }), ...(isExternal && { isExternal }) }
        return { ...node, metadata: { ...metadata, properties } }
      }),
      edges
    )

    it.each(KEYS)('%s changes the picture, and only when it is on and has data', async (key) => {
      for (const each of KEYS) store().toggleAtmosphereOverlay(each)
      const [off, plainOff] = [
        await appearanceOf(skin, conformanceGraph),
        await appearanceOf(skin, plain),
      ]
      store().toggleAtmosphereOverlay(key)
      expect(await appearanceOf(skin, conformanceGraph)).not.toBe(off)
      expect(await appearanceOf(skin, plain)).toBe(plainOff)
      store().setLodLevel(2)
      const far = await appearanceOf(skin, conformanceGraph)
      store().toggleAtmosphereOverlay(key)
      expect(await appearanceOf(skin, conformanceGraph)).toBe(far)
    })
  })

  describe('ground', () => {
    it.each([0, 0.5, 1])('draws at opacity %f', async (opacity) => {
      const scene = await draw(<skin.Ground width={20} depth={20} opacity={opacity} />)
      expect(countCorners(scene)).toBeGreaterThan(0)
    })
  })

  describe('behavior', () => {
    const world = async () => {
      store().setActiveSkin(skin.id)
      await act(async () => store().setParseResult(toParseResult(conformanceGraph)))
      return draw(<CityView />)
    }

    /**
     * Uses what the pointer meets first when it comes from above, close to the place of a node.
     * Where that is only the ground of the file, it tries a little farther.
     */
    function touch(scene: THREE.Scene, id: string, handler: Handler, result: () => string | null) {
      const { x, z } = store().layoutPositions.get(id)!
      scene.updateMatrixWorld(true)
      const offsets = [0, -0.2, 0.2, -0.4, 0.4]
      for (const [dx, dz] of offsets.flatMap((a) => offsets.map((b) => [a, b] as const))) {
        const from = new THREE.Vector3(x + dx, 100, z + dz)
        const ray = new THREE.Raycaster(from, new THREE.Vector3(0, -1, 0))
        ray.camera = new THREE.PerspectiveCamera()
        for (const hit of ray.intersectObject(scene, true)) {
          if (hit.object instanceof THREE.Sprite) continue
          let target: THREE.Object3D | null = hit.object
          while (target && !handlersOf(target)?.[handler]) target = target.parent
          if (!target) continue
          act(() =>
            handlersOf(target!)?.[handler]?.({ ...hit, stopPropagation: () => {}, delta: 0 })
          )
          break
        }
        if (!result()?.startsWith('file') && result() !== null) return
      }
    }

    it.each(Object.entries(NODE_OF_KIND).filter(([kind]) => kind !== 'file'))(
      'shows a node of kind %s at its place: a click there selects it',
      async (_kind, id) => {
        const scene = await world()
        touch(scene, id, 'onClick', () => store().selectedNodeId)
        expect(store().selectedNodeId).toBe(id)
      }
    )

    it('flies to a node on a double click', async () => {
      const scene = await world()
      touch(scene, 'ClassB', 'onDoubleClick', () => store().pendingFlyToNodeId)
      expect(store().pendingFlyToNodeId).toBe('ClassB')
    })

    it.each([
      [250, 1],
      [150, 2],
      [90, 3],
      [40, 4],
      [10, 5],
    ])('at a distance of %i has level of detail %i', async (distance, level) => {
      await world()
      const { x, y, z } = store().camera.target
      camera.position.set(x, y + distance, z)
      await draw(<CityView />)
      expect(store().lodLevel).toBe(level)
    })

    it('is the same again after changing to the other skin and back', async () => {
      // Selecting would turn the camera for a moment
      store().toggleCameraTiltAssist()
      await world()
      act(() => {
        store().selectNode('ClassB')
        store().setHoveredNode('ClassB')
      })
      const look = async () => countCorners(await draw(<CityView />))
      const state = () => {
        const { camera, selectedNodeId, focusedGroupId, lodLevel, citySettings } = store()
        const { visibleLayers, layoutPositions } = store()
        return JSON.stringify([
          [camera, selectedNodeId, focusedGroupId, lodLevel, citySettings, visibleLayers],
          [...layoutPositions],
        ])
      }
      // A moment after it appears, the city notes which folder is nearest to the camera
      const settle = () => act(async () => new Promise((done) => setTimeout(done, 400)))
      const corners = await look()
      await settle()
      const before = state()
      const other = skin.id === 'architect' ? 'gardener' : 'architect'
      await act(async () => store().setActiveSkin(other))
      expect(await look()).not.toBe(corners)
      await settle()
      expect(state()).toBe(before)
      expect(store().hoveredNodeId).toBeNull()
      await act(async () => store().setActiveSkin(skin.id))
      expect(await look()).toBe(corners)
      await settle()
      expect(state()).toBe(before)
    })
  })

  describe('empty codebase', () => {
    it.each(LAYERS)('%s draws nothing and does not fail', async (name) => {
      expect(await cornersOf(skin, name, emptyGraph)).toBe(0)
    })
  })
})
