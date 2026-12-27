/**
 * Nested types on a roof in x-ray mode (review of 13-14): the tiers of the roof garden of the
 * architect, and the blossoms of the gardener, are see-through like the structure under them,
 * and the tiers keep an outline. Both are solid without x-ray.
 */

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import * as THREE from 'three'
import { useCanvasStore } from '../store'
import { CityView } from '../layouts/city/CityView'
import { interiorGraph, toRealisticParseResult } from '../interior/interiorFixtures'
import { useMembrane } from '../interior/membraneStore'
import { ROOFTOP_GAP, TIER_HEIGHT } from '../components/buildings/RooftopGarden'
import { createGraph } from './conformanceFixtures'
import { drawIn, renderer } from './conformanceHarness'
import { skins } from './index'
import type { SceneSkin } from './types'
import type { IVMGraph, IVMNode } from '../../../shared/types'

extend(THREE as unknown as Parameters<typeof extend>[0])

vi.mock('@react-three/drei', async (importActual) => ({
  ...(await importActual<typeof import('@react-three/drei')>()),
  Text: () => <group name="text" />,
  Html: () => <group name="html" />,
}))

const store = () => useCanvasStore.getState()
const SEE_THROUGH = 0.1

const holder = interiorGraph.nodes.find(({ id }) => id === 'Single')!
const inner: IVMNode = {
  ...holder,
  id: 'Single.Inner',
  parentId: 'Single',
  metadata: { ...holder.metadata, label: 'Inner' },
}
const nested = createGraph([...interiorGraph.nodes, inner], [])

let root: ReconcilerRoot<HTMLCanvasElement>
let r3f: RootStore
let scene: THREE.Scene
let time = 1

const frames = (count = 4) =>
  act(async () => {
    for (let i = 0; i < count; i++) r3f.getState().advance(time++)
  })

async function show(graph: IVMGraph) {
  await act(async () => store().setParseResult(toRealisticParseResult(graph)))
  const drawn = await drawIn(root, <CityView />)
  r3f = drawn.r3f
  scene = drawn.scene
  await frames()
}

const box = (id: string) => store().envelopes.byId.get(id)!

/** The opacity of the meshes a ray from above meets over the roof of the structure */
function opacitiesOverRoof(id: string): number[] {
  const { min, max } = box(id)
  scene.updateMatrixWorld(true)
  const ray = new THREE.Raycaster(
    new THREE.Vector3((min.x + max.x) / 2, 1000, (min.z + max.z) / 2),
    new THREE.Vector3(0, -1, 0)
  )
  ray.camera = new THREE.PerspectiveCamera()
  return ray
    .intersectObject(scene, true)
    .filter(({ point, object }) => point.y > max.y + 0.01 && object instanceof THREE.Mesh)
    .flatMap(({ object }) => {
      const { material } = object as THREE.Mesh
      return (Array.isArray(material) ? material : [material]).map((m) => m.opacity)
    })
}

/** Every corner of every line of the scene, as the world sees them */
function lineCorners(): THREE.Vector3[] {
  const corners: THREE.Vector3[] = []
  scene.updateMatrixWorld(true)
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

describe.each(Object.values(skins))('nested types in x-ray: $id', (skin: SceneSkin) => {
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    time = 1
    store().reset()
    useMembrane.getState().clear()
    store().setActiveSkin(skin.id)
    store().setCameraPosition({ x: 0, y: 400, z: 0 })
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

  if (skin.id === 'architect') {
    it('has solid tiers on the roof without x-ray', async () => {
      await show(nested)
      const over = opacitiesOverRoof('Single')
      expect(over.length).toBeGreaterThan(0)
      expect(Math.min(...over)).toBe(1)
    })

    it('makes every tier on the roof see-through in x-ray', async () => {
      await show(nested)
      act(() => store().toggleXRay())
      await frames()
      const over = opacitiesOverRoof('Single')
      expect(over.length).toBeGreaterThan(0)
      expect(Math.max(...over)).toBeLessThanOrEqual(SEE_THROUGH)
    })

    it('outlines the tier in x-ray, and takes the outline away again', async () => {
      await show(nested)
      const { min, max } = box('Single')
      const half = ((max.x - min.x) * 0.6) / 2
      const top = {
        x: (min.x + max.x) / 2 + half,
        y: max.y + ROOFTOP_GAP + TIER_HEIGHT,
        z: (min.z + max.z) / 2 + half,
      }
      const hasTop = () =>
        lineCorners().some(
          (corner) => corner.distanceTo(new THREE.Vector3(top.x, top.y, top.z)) < 0.01
        )
      expect(hasTop()).toBe(false)
      act(() => store().toggleXRay())
      await frames()
      expect(hasTop()).toBe(true)
      act(() => store().toggleXRay())
      await frames()
      expect(hasTop()).toBe(false)
    })
  } else {
    // A blossom is a ball of leaves above the crown, one for each level of nested types
    const blossomOpacities = () => {
      const { min, max } = box('Single')
      const found: number[] = []
      scene.updateMatrixWorld(true)
      scene.traverseVisible((object) => {
        if (!(object instanceof THREE.InstancedMesh)) return
        if (!(object.geometry instanceof THREE.IcosahedronGeometry)) return
        const matrix = new THREE.Matrix4()
        const place = new THREE.Vector3()
        for (let i = 0; i < object.count; i++) {
          object.getMatrixAt(i, matrix)
          place.setFromMatrixPosition(matrix).applyMatrix4(object.matrixWorld)
          const isAbove = place.y > max.y
          const isOnTop = Math.abs(place.x - (min.x + max.x) / 2) < 0.01
          if (!isAbove || !isOnTop) continue
          const { material } = object
          found.push(...(Array.isArray(material) ? material : [material]).map((m) => m.opacity))
        }
      })
      return found
    }

    it('fades the blossom of a plant with nested types like its leaves, and only in x-ray', async () => {
      await show(nested)
      expect(blossomOpacities().length).toBeGreaterThan(0)
      expect(Math.min(...blossomOpacities())).toBe(1)
      act(() => store().toggleXRay())
      await frames()
      expect(Math.max(...blossomOpacities())).toBeLessThanOrEqual(SEE_THROUGH)
    })
  }
})
