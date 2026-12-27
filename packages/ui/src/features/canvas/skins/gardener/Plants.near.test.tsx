/**
 * A plant near the camera leaves the shared batches and is drawn on its own, so that its leaves
 * can fade. The others are not touched. Runs the real react-three-fiber.
 */

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import * as THREE from 'three'
import { interiorGraph } from '../../interior/interiorFixtures'
import { useMembrane } from '../../interior/membraneStore'
import { useCanvasStore } from '../../store'
import { renderer } from '../conformanceHarness'
import { HEALTHY, toPlantItem } from './plantItems'
import { PLANT_LOOKS } from './plantKinds'
import { Plants } from './Plants'
import { growPlant } from './treeGeometry'

extend(THREE as unknown as Parameters<typeof extend>[0])

const tree = (id: string, x: number) =>
  toPlantItem(
    id,
    { x, y: 0, z: 0 },
    PLANT_LOOKS.tree,
    growPlant('tree', { width: 2.5, height: 5 }, 3, () => 0.5),
    [],
    HEALTHY
  )
const plants = [tree('a', 0), tree('b', 10)]

let root: ReconcilerRoot<HTMLCanvasElement>
let store: RootStore

const meshes = () => {
  const found: THREE.InstancedMesh[] = []
  store.getState().scene.traverse((object) => {
    if (object instanceof THREE.InstancedMesh) found.push(object)
  })
  return found
}

/** How many instances of the meshes have a size, i.e. are drawn */
const drawn = (mesh: THREE.InstancedMesh) => {
  const matrix = new THREE.Matrix4()
  let count = 0
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix)
    if (new THREE.Vector3().setFromMatrixScale(matrix).x > 0) count++
  }
  return count
}
const totalDrawn = () => meshes().reduce((sum, mesh) => sum + drawn(mesh), 0)
const leafOpacities = () =>
  meshes().map((mesh) => (mesh.material as THREE.MeshStandardMaterial).opacity)

describe('Plants near the camera', () => {
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    useMembrane.getState().clear()
    useCanvasStore.getState().reset()
    root = createRoot(document.createElement('canvas'))
    await root.configure({
      gl: renderer,
      frameloop: 'never',
      size: { width: 100, height: 100, top: 0, left: 0 },
    })
    await act(async () => {
      store = root.render(<Plants plants={plants} graph={interiorGraph} />)
    })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    useMembrane.getState().clear()
    vi.unstubAllGlobals()
  })

  it('draws the whole garden in the shared batches when no plant is near', () => {
    expect(meshes()).toHaveLength(2)
    expect(totalDrawn()).toBe(
      plants.reduce((sum, { limbs, clumps }) => sum + limbs.length + clumps.length, 0)
    )
  })

  it('draws every plant once while one is near, and the others in the same batches', () => {
    const before = totalDrawn()
    const batches = meshes()
    act(() => useMembrane.getState().update(new Map([['a', { wall: 0.5, interior: 0.5 }]])))
    expect(totalDrawn()).toBe(before)
    // The shared batches are the same meshes: nothing was rebuilt for the plant that left
    expect(meshes().slice(0, 2)).toEqual(batches)
    expect(meshes().length).toBeGreaterThan(2)
  })

  it('fades the near plant and no other', () => {
    act(() => useMembrane.getState().update(new Map([['a', { wall: 0.5, interior: 0.5 }]])))
    const opacities = leafOpacities()
    expect(opacities).toContain(0.5)
    expect(opacities.filter((opacity) => opacity === 1).length).toBeGreaterThanOrEqual(2)
  })

  it('puts the plant back in the batches when the camera goes away', () => {
    act(() => useMembrane.getState().update(new Map([['a', { wall: 0.5, interior: 0.5 }]])))
    act(() => useMembrane.getState().clear())
    expect(meshes()).toHaveLength(2)
    expect(totalDrawn()).toBe(
      plants.reduce((sum, { limbs, clumps }) => sum + limbs.length + clumps.length, 0)
    )
  })

  it('fades the wood of the near plant too, so that its own branches do not hide the names', () => {
    const depthWrites = () => meshes().map((mesh) => (mesh.material as THREE.Material).depthWrite)
    expect(depthWrites().every(Boolean)).toBe(true)
    act(() => useMembrane.getState().update(new Map([['a', { wall: 0.5, interior: 0.5 }]])))
    const batches = meshes()
    // The two shared batches (wood and leaves of the other plants) are still solid
    expect(batches.slice(0, 2).map((mesh) => (mesh.material as THREE.Material).depthWrite)).toEqual(
      [true, true]
    )
    // The wood and the leaves of the near plant write no depth: a name behind them is not hidden
    const own = batches.slice(2)
    expect(own).toHaveLength(2)
    for (const mesh of own) {
      const material = mesh.material as THREE.MeshStandardMaterial
      expect(material.depthWrite).toBe(false)
      expect(material.transparent).toBe(true)
    }
    const [wood] = own
    expect((wood!.material as THREE.MeshStandardMaterial).opacity).toBeLessThan(1)
    // ... but the plant stays in view, also when its inside shows fully
    act(() => useMembrane.getState().update(new Map([['a', { wall: 0.0, interior: 1 }]])))
    expect(
      (meshes().slice(2)[0]!.material as THREE.MeshStandardMaterial).opacity
    ).toBeGreaterThanOrEqual(0.3)
  })
})
