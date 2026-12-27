/**
 * X-ray mode (story 13-14): every structure of the city is see-through, at any distance, and
 * still shows its real outline and size. Only the interiors (rooms and names) are limited: to the
 * nearest few. A see-through structure is still there to be clicked.
 *
 * The city has more classes than the interiors' maximum, a class far beyond their range, and one
 * of each of the batched kinds (function, variable, enum, interface).
 */

import { act, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import * as THREE from 'three'
import { useCanvasStore } from '../store'
import { CityView } from '../layouts/city/CityView'
import { MAX_INTERIORS, XRAY_CHOICE } from '../interior/interiorSelection'
import { interiorGraph, toRealisticParseResult } from '../interior/interiorFixtures'
import { useMembrane } from '../interior/membraneStore'
import { distanceToEnvelope } from '../hooks/structureEnvelopes'
import { conformanceGraph, createGraph } from './conformanceFixtures'
import { drawIn, handlersOf, renderer } from './conformanceHarness'
import { skins } from './index'
import type { SceneSkin } from './types'
import type { IVMGraph, IVMNode, Position3D } from '../../../shared/types'

extend(THREE as unknown as Parameters<typeof extend>[0])

vi.mock('@react-three/drei', async (importActual) => ({
  ...(await importActual<typeof import('@react-three/drei')>()),
  Text: () => <group name="text" />,
  Html: () => <group name="html" />,
}))

const store = () => useCanvasStore.getState()
const OVERVIEW = { x: 0, y: 400, z: 0 }
/** Faint enough to see through; the store's x-ray opacity is 0.05 */
const SEE_THROUGH = 0.1
/** An interface is glass even without x-ray, but not as faint as this */
const SOLID = 0.2

const copyOf = (id: string, as: string): IVMNode => ({
  ...conformanceGraph.nodes.find((node) => node.id === id)!,
  id: as,
  parentId: 'file',
  metadata: {
    ...conformanceGraph.nodes.find((node) => node.id === id)!.metadata,
    path: 'src/area/shapes.ts',
  },
})

const CROWD = Array.from({ length: 20 }, (_, i) => ({
  ...interiorGraph.nodes.find(({ id }) => id === 'Single')!,
  id: `Crowd${i}`,
  parentId: 'file',
}))
const BATCHED = [
  copyOf('functionA', 'Fn'),
  copyOf('variableA', 'Var'),
  copyOf('EnumB', 'Enum'),
  copyOf('InterfaceB', 'Iface'),
]
const crowdedGraph = createGraph([...interiorGraph.nodes, ...CROWD, ...BATCHED], [])

let root: ReconcilerRoot<HTMLCanvasElement>
let r3f: RootStore
let scene: THREE.Scene
let time = 1

const frames = (count = 4) =>
  act(async () => {
    for (let i = 0; i < count; i++) r3f.getState().advance(time++)
  })

async function show(graph: IVMGraph, element: ReactNode = <CityView />) {
  await act(async () => store().setParseResult(toRealisticParseResult(graph)))
  const drawn = await drawIn(root, element)
  r3f = drawn.r3f
  scene = drawn.scene
  await frames()
}

const box = (id: string) => store().envelopes.byId.get(id)!

/** The opacity of everything a ray from far above meets inside the structure, top first */
function opacitiesAbove(id: string): number[] {
  const { min, max } = box(id)
  scene.updateMatrixWorld(true)
  const ray = new THREE.Raycaster(
    new THREE.Vector3((min.x + max.x) / 2, 1000, (min.z + max.z) / 2),
    new THREE.Vector3(0, -1, 0)
  )
  ray.camera = new THREE.PerspectiveCamera()
  return ray
    .intersectObject(scene, true)
    .filter(({ point, object }) => point.y > min.y + 0.05 && object instanceof THREE.Mesh)
    .flatMap(({ object }) => {
      const { material } = object as THREE.Mesh
      return (Array.isArray(material) ? material : [material]).map((m) => m.opacity)
    })
}

/** Every corner of every line of the scene, as the world sees them */
function lineCorners(): THREE.Vector3[] {
  const corners: THREE.Vector3[] = []
  scene.traverseVisible((object) => {
    if (!(object instanceof THREE.LineSegments)) return
    const position = object.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) {
      corners.push(
        new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld)
      )
    }
  })
  return corners
}

const hasCorner = (corners: THREE.Vector3[], { x, y, z }: Position3D) =>
  corners.some((corner) => corner.distanceTo(new THREE.Vector3(x, y, z)) < 0.01)

const STRUCTURES = ['Remote', 'Crowd0', 'Crowd19', 'Trio', 'Fn', 'Var', 'Enum', 'Iface']

describe.each(Object.values(skins))('x-ray: $id', (skin: SceneSkin) => {
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    time = 1
    store().reset()
    useMembrane.getState().clear()
    store().setActiveSkin(skin.id)
    store().setCameraPosition(OVERVIEW)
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
    useMembrane.getState().clear()
    vi.unstubAllGlobals()
  })

  it('has more classes than interiors, and structures beyond their range', async () => {
    await show(crowdedGraph)
    expect(CROWD.length).toBeGreaterThan(MAX_INTERIORS)
    for (const id of STRUCTURES) expect(box(id)).toBeDefined()
    // From the overview, nothing is in range
    expect(distanceToEnvelope(OVERVIEW, box('Remote'))).toBeGreaterThan(XRAY_CHOICE.range)
  })

  if (skin.id === 'architect') {
    it.each(STRUCTURES)('is solid without x-ray: a ray meets %s', async (id) => {
      await show(crowdedGraph)
      expect(opacitiesAbove(id).some((opacity) => opacity > SOLID)).toBe(true)
    })

    it.each(STRUCTURES)('makes %s see-through from the overview', async (id) => {
      await show(crowdedGraph)
      act(() => store().toggleXRay())
      await frames()
      const opacities = opacitiesAbove(id)
      // Something is there to be clicked, and none of it hides what is behind
      expect(opacities.length).toBeGreaterThan(0)
      expect(Math.max(...opacities)).toBeLessThanOrEqual(SEE_THROUGH)
    })

    it.each(STRUCTURES)('keeps the real outline and size of %s', async (id) => {
      await show(crowdedGraph)
      act(() => store().toggleXRay())
      await frames()
      const { min, max } = box(id)
      const corners = lineCorners()
      expect(hasCorner(corners, min)).toBe(true)
      expect(hasCorner(corners, max)).toBe(true)
      expect(hasCorner(corners, { x: min.x, y: max.y, z: max.z })).toBe(true)
    })

    it('draws the outlines of all structures as few objects, not one for each', async () => {
      await show(crowdedGraph)
      act(() => store().toggleXRay())
      await frames()
      const lines: THREE.LineSegments[] = []
      scene.traverseVisible((object) => {
        if (object instanceof THREE.LineSegments) lines.push(object)
      })
      const outlines = lines.filter(
        (line) => line.geometry.getAttribute('position').count >= store().envelopes.byId.size * 24
      )
      expect(outlines).toHaveLength(1)
    })

    it('takes outlines and see-through walls away again when x-ray is turned off', async () => {
      await show(crowdedGraph)
      const before = lineCorners().length
      act(() => store().toggleXRay())
      await frames()
      expect(lineCorners().length).toBeGreaterThan(before)
      act(() => store().toggleXRay())
      await frames()
      expect(lineCorners().length).toBe(before)
      for (const id of STRUCTURES) {
        expect(opacitiesAbove(id).some((opacity) => opacity > SOLID)).toBe(true)
      }
    })

    it('does not let the outlines take a click', async () => {
      await show(crowdedGraph)
      act(() => store().toggleXRay())
      await frames()
      const { min, max } = box('Crowd7')
      // Straight down along an edge of the box
      const ray = new THREE.Raycaster(
        new THREE.Vector3(min.x, 1000, min.z),
        new THREE.Vector3(0, -1, 0)
      )
      ray.params.Line = { threshold: 0.5 }
      ray.camera = new THREE.PerspectiveCamera()
      const lineHits = ray
        .intersectObject(scene, true)
        .filter(({ object }) => object instanceof THREE.LineSegments)
      expect(lineHits.filter(({ point }) => point.y < max.y)).toHaveLength(0)
    })
  } else {
    it('fades the leaves of every plant, and keeps the wood', async () => {
      await show(crowdedGraph)
      const opacities = () => {
        const found: number[] = []
        scene.traverseVisible((object) => {
          if (!(object instanceof THREE.InstancedMesh)) return
          const { material } = object
          found.push(...(Array.isArray(material) ? material : [material]).map((m) => m.opacity))
        })
        return found
      }
      expect(opacities().filter((opacity) => opacity <= SEE_THROUGH)).toHaveLength(0)
      act(() => store().toggleXRay())
      await frames()
      expect(opacities().filter((opacity) => opacity <= SEE_THROUGH).length).toBeGreaterThan(0)
      expect(opacities().filter((opacity) => opacity > 0.5).length).toBeGreaterThan(0)
      act(() => store().toggleXRay())
      await frames()
      expect(opacities().filter((opacity) => opacity <= SEE_THROUGH)).toHaveLength(0)
    })
  }

  describe('clicks', () => {
    function clickDown(id: string) {
      const { min, max } = box(id)
      scene.updateMatrixWorld(true)
      const ray = new THREE.Raycaster(
        new THREE.Vector3((min.x + max.x) / 2, 1000, (min.z + max.z) / 2),
        new THREE.Vector3(0, -1, 0)
      )
      ray.camera = new THREE.PerspectiveCamera()
      for (const hit of ray.intersectObject(scene, true)) {
        let target: THREE.Object3D | null = hit.object
        while (target && !handlersOf(target)?.onClick) target = target.parent
        if (!target) continue
        act(() => handlersOf(target!)?.onClick?.({ ...hit, stopPropagation: () => {}, delta: 0 }))
        return
      }
    }

    it.each(['Remote', 'Crowd0', 'Crowd19'])(
      'picks %s from the overview, see-through and without an interior',
      async (id) => {
        await show(crowdedGraph)
        act(() => store().toggleXRay())
        await frames()
        expect(useMembrane.getState().shown.has(id)).toBe(false)
        clickDown(id)
        expect(store().selectedNodeId).toBe(id)
      }
    )
  })
})
