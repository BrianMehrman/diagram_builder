/**
 * The outer wall of a class building while the camera is near: it fades with the membrane and
 * stops taking clicks. Runs the real react-three-fiber; only the graphics card is replaced.
 */

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import * as THREE from 'three'
import { useMembrane } from '../../interior/membraneStore'
import { interiorGraph } from '../../interior/interiorFixtures'
import { renderer } from '../../skins/conformanceHarness'
import { AbstractBuilding } from './AbstractBuilding'
import { BaseClassBuilding } from './BaseClassBuilding'
import { ClassBuilding } from './ClassBuilding'
import { InterfaceBuilding } from './InterfaceBuilding'

extend(THREE as unknown as Parameters<typeof extend>[0])

vi.mock('@react-three/drei', async (importActual) => ({
  ...(await importActual<typeof import('@react-three/drei')>()),
  Text: () => <group name="text" />,
  Edges: () => <group name="edges" />,
}))

const holder = interiorGraph.nodes.find(({ id }) => id === 'Trio')!
const position = { x: 0, y: 0, z: 0 }
const BUILDINGS = {
  ClassBuilding,
  BaseClassBuilding,
  AbstractBuilding,
  InterfaceBuilding,
}

let root: ReconcilerRoot<HTMLCanvasElement>
let store: RootStore

describe.each(Object.entries(BUILDINGS))('%s wall', (_name, Building) => {
  const render = () =>
    act(async () => {
      store = root.render(<Building node={holder} position={position} graph={interiorGraph} />)
    })

  /** The wall: the biggest mesh of the building */
  const wall = () => {
    const meshes: THREE.Mesh[] = []
    store.getState().scene.traverse((object) => {
      if (object instanceof THREE.Mesh) meshes.push(object)
    })
    return meshes[0]!
  }
  const opacityOf = () => (wall().material as THREE.MeshStandardMaterial).opacity
  const isHit = () => {
    const mesh = wall()
    mesh.updateMatrixWorld(true)
    const { x, y, z } = mesh.getWorldPosition(new THREE.Vector3())
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y, z + 10), new THREE.Vector3(0, 0, -1))
    return ray.intersectObject(mesh).length > 0
  }

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    useMembrane.getState().clear()
    root = createRoot(document.createElement('canvas'))
    await root.configure({
      gl: renderer,
      frameloop: 'never',
      size: { width: 100, height: 100, top: 0, left: 0 },
    })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    useMembrane.getState().clear()
    vi.unstubAllGlobals()
  })

  it('is solid and takes clicks when the camera is not near', async () => {
    await render()
    expect(opacityOf()).toBeGreaterThan(0.45)
    expect(isHit()).toBe(true)
  })

  it('fades as the membrane says, and does not hide what is behind it', async () => {
    await render()
    const before = opacityOf()
    act(() => useMembrane.getState().update(new Map([['Trio', { wall: 0.5, interior: 0.5 }]])))
    expect(opacityOf()).toBeCloseTo(before * 0.5)
    const material = wall().material as THREE.MeshStandardMaterial
    expect(material.transparent).toBe(true)
    expect(material.depthWrite).toBe(false)
  })

  it('gets a new material when it first turns transparent: three.js keeps the opaque shader otherwise', async () => {
    await render()
    const solid = wall().material
    act(() => useMembrane.getState().update(new Map([['Trio', { wall: 0.5, interior: 0.5 }]])))
    expect(wall().material).not.toBe(solid)
  })

  it('lets clicks through once it has faded', async () => {
    await render()
    act(() => useMembrane.getState().update(new Map([['Trio', { wall: 0.12, interior: 1 }]])))
    expect(isHit()).toBe(false)
  })

  it('does not fade for another structure', async () => {
    await render()
    const before = opacityOf()
    act(() => useMembrane.getState().update(new Map([['Single', { wall: 0.12, interior: 1 }]])))
    expect(opacityOf()).toBe(before)
    expect(isHit()).toBe(true)
  })
})
