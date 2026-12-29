/**
 * The outside of the architect's buildings shows the visibility of the methods (story 14-9).
 * The colours inside, for both skins, are tested in skinInterior.test.tsx ("Kinds").
 *
 * The city is made as the parser makes it: the methods are in the full graph and not in the
 * Symbol tier that the city is laid out from. The garden shows nothing of this on the outside of
 * a tree (decided), so there is nothing to check there.
 */

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot } from '@react-three/fiber'
import * as THREE from 'three'
import { useCanvasStore } from '../store'
import { CityView } from '../layouts/city/CityView'
import { interiorGraph, toRealisticParseResult } from '../interior/interiorFixtures'
import { VISIBILITY_HEX } from '../visibilityPalette'
import { drawIn, renderer } from './conformanceHarness'

extend(THREE as unknown as Parameters<typeof extend>[0])

vi.mock('@react-three/drei', async (importActual) => ({
  ...(await importActual<typeof import('@react-three/drei')>()),
  Text: () => <group name="text" />,
  Html: () => <group name="html" />,
}))

const store = () => useCanvasStore.getState()
const key = (hex: string) =>
  new THREE.Color(hex)
    .toArray()
    .map((v) => Math.fround(v))
    .join()

describe('floor bands of the architect skin', () => {
  let root: ReconcilerRoot<HTMLCanvasElement>

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    store().reset()
    store().setActiveSkin('architect')
    store().setCameraPosition({ x: 0, y: 300, z: 0 })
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

  it('shows the visibility of the methods on the outside, with methods only in the full graph', async () => {
    await act(async () => store().setParseResult(toRealisticParseResult(interiorGraph)))
    const { scene } = await drawIn(root, <CityView />)

    // The colour of every vertex that has one (flat colours per triangle: floorBands.test.tsx)
    const colours = new Set<string>()
    scene.traverse((object) => {
      const col = (
        (object as THREE.Mesh).geometry as THREE.BufferGeometry | undefined
      )?.getAttribute('color')
      if (!col) return
      for (let v = 0; v < col.count; v++)
        colours.add([col.getX(v), col.getY(v), col.getZ(v)].join())
    })

    // Trio has a public, a protected and a private method: all three colours show outside
    for (const visibility of ['public', 'protected', 'private'] as const) {
      expect(colours, visibility).toContain(key(VISIBILITY_HEX[visibility]))
    }
  })
})
