/**
 * Moving the camera must not move the camera: near the ground the layout follows the group that is
 * nearest to it, and a new layout used to frame the whole city again.
 */
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot } from '@react-three/fiber'
import * as THREE from 'three'
import { CameraController } from './Canvas3D'
import { CityView } from './layouts/city/CityView'
import { getModuleGroups } from './layouts/city/moduleGroups'
import { createRepoGraph } from './layout/testing/repoGraph'
import { toParseResult } from './skins/conformanceFixtures'
import { drawIn, renderer } from './skins/conformanceHarness'
import { useCanvasStore } from './store'

extend(THREE as unknown as Parameters<typeof extend>[0])

vi.mock('@react-three/drei', async (importActual) => ({
  ...(await importActual<typeof import('@react-three/drei')>()),
  Text: () => <group />,
  Html: () => <group />,
  OrbitControls: () => null,
}))

const store = () => useCanvasStore.getState()
const files = Object.fromEntries(
  Array.from({ length: 60 }, (_, i) => [`src/area-${i % 6}/file-${i}.ts`, 2])
)
let root: ReconcilerRoot<HTMLCanvasElement>

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  store().reset()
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

it('frames the city once, and leaves the camera alone when another group is the nearest', async () => {
  const start = store().camera.position
  await act(async () => store().setParseResult(toParseResult(createRepoGraph({ files }))))
  await drawIn(
    root,
    <>
      <CameraController />
      <CityView />
    </>
  )
  expect(store().camera.position).not.toEqual(start)

  const put = { x: 12, y: 70, z: -8 }
  act(() => {
    store().setLodLevel(3)
    store().setCamera({ position: put, target: { x: 12, y: 0, z: -28 } })
  })
  // The camera is near one group after another
  const groups = getModuleGroups(store().parseResult!)
  expect(groups.length).toBeGreaterThan(2)
  for (const { id } of groups) {
    await act(async () => store().setFocusedGroupId(id))
    expect(store().camera.position).toEqual(put)
  }
})
