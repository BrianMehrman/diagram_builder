/**
 * Changing the skin takes the whole scene away and draws another one. What the old scene put on
 * the graphics card must be given back, or every change leaves some of it behind.
 *
 * What is shared (made once for the module) comes back with the skin and may stay. Everything
 * else in the first scene must have been disposed.
 */

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot } from '@react-three/fiber'
import * as THREE from 'three'
import { useCanvasStore } from '../store'
import { CityView } from '../layouts/city/CityView'
import { conformanceGraph, toParseResult } from './conformanceFixtures'
import { drawIn, renderer } from './conformanceHarness'
import { skins } from './index'

extend(THREE as unknown as Parameters<typeof extend>[0])

vi.mock('@react-three/drei', async (importActual) => ({
  ...(await importActual<typeof import('@react-three/drei')>()),
  Text: () => <group name="text" />,
  Html: () => <group name="html" />,
}))

type Resource = THREE.BufferGeometry | THREE.Material
const store = () => useCanvasStore.getState()

/** Every geometry and material in the scene, with the object that has it */
function resourcesOf(scene: THREE.Scene): Map<Resource, string> {
  const found = new Map<Resource, string>()
  scene.traverse((object) => {
    const { geometry, material } = object as Partial<THREE.Mesh>
    const owner = object.name || object.parent?.name || object.type
    if (geometry) found.set(geometry, `${geometry.type} of ${object.type} ${owner}`)
    for (const one of [material ?? []].flat()) {
      found.set(one, `${one.type} of ${object.type} ${owner}`)
    }
  })
  return found
}

describe.each(Object.values(skins))('graphics memory: $id', (skin) => {
  let root: ReconcilerRoot<HTMLCanvasElement>

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    store().reset()
    store().setLodLevel(4)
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

  it('gives everything back when the skin changes', async () => {
    store().setActiveSkin(skin.id)
    await act(async () => store().setParseResult(toParseResult(conformanceGraph)))
    const before = resourcesOf((await drawIn(root, <CityView />)).scene)
    const disposed = new Set<Resource>()
    for (const resource of before.keys()) {
      const note = () => disposed.add(resource)
      if (resource instanceof THREE.Material) resource.addEventListener('dispose', note)
      else resource.addEventListener('dispose', note)
    }
    expect(before.size).toBeGreaterThan(10)

    const other = skin.id === 'architect' ? 'gardener' : 'architect'
    for (const id of [other, skin.id] as const) {
      await act(async () => store().setActiveSkin(id))
      await drawIn(root, <CityView />)
    }
    // The scene graph disposes what it made itself in idle time
    await act(async () => new Promise((done) => setTimeout(done, 100)))
    const { scene } = await drawIn(root, <CityView />)
    const shared = resourcesOf(scene)

    const left = [...before].filter(([one]) => !disposed.has(one) && !shared.has(one))
    expect(left.map(([, what]) => what)).toEqual([])
  })
})
