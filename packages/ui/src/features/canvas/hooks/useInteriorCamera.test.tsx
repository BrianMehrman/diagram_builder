/**
 * The camera follows the distance to the nearest structure. The real react-three-fiber runs;
 * only the graphics card is replaced.
 */

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import * as THREE from 'three'
import { useCanvasStore } from '../store'
import { renderer } from '../skins/conformanceHarness'
import { buildEnvelopeIndex, EMPTY_ENVELOPES } from './structureEnvelopes'
import {
  DEFAULT_MOVE_SPEED,
  DEFAULT_NEAR,
  DEFAULT_ZOOM_SPEED,
  INTERIOR_MOVE_SPEED,
  INTERIOR_NEAR,
  INTERIOR_ZOOM_SPEED,
} from './interiorCameraParams'
import {
  nearestStructureDistance,
  useInteriorCamera,
  type ScaledControls,
} from './useInteriorCamera'

const store = () => useCanvasStore.getState()

/** A building 2.5 wide and 4 high on the ground at the origin */
const BUILDING = {
  id: 'building',
  min: { x: -1.25, y: 0, z: -1.25 },
  max: { x: 1.25, y: 4, z: 1.25 },
}

let controls: ScaledControls | null = null
function Probe() {
  useInteriorCamera(() => controls)
  return null
}

let root: ReconcilerRoot<HTMLCanvasElement>
let r3f: RootStore
let time = 1

const frame = (count = 1) =>
  act(async () => {
    for (let i = 0; i < count; i++) r3f.getState().advance((time += 16) / 1000)
  })

const camera = () => r3f.getState().camera as THREE.PerspectiveCamera
const orbit = (): ScaledControls => ({ zoomSpeed: DEFAULT_ZOOM_SPEED })
const fly = (): ScaledControls => ({ movementSpeed: DEFAULT_MOVE_SPEED })
const place = (x: number, y: number, z: number) => camera().position.set(x, y, z)

describe('useInteriorCamera', () => {
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    store().reset()
    controls = fly()
    time = 1
    root = createRoot(document.createElement('canvas'))
    await root.configure({
      gl: renderer,
      frameloop: 'never',
      size: { width: 100, height: 100, top: 0, left: 0 },
    })
    store().setEnvelopes(buildEnvelopeIndex([BUILDING]))
    await act(async () => {
      r3f = root.render(<Probe />)
      return Promise.resolve()
    })
    place(200, 5, 200)
    await frame(3)
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    store().reset()
    vi.unstubAllGlobals()
  })

  it('keeps the exact defaults far from every structure', async () => {
    await frame(60)
    expect(camera().near).toBe(DEFAULT_NEAR)
    expect(controls?.movementSpeed).toBe(DEFAULT_MOVE_SPEED)
  })

  it('takes the interior values inside a structure', async () => {
    place(0, 2, 0)
    await frame(120)
    expect(camera().near).toBe(INTERIOR_NEAR)
    expect(controls?.movementSpeed).toBe(INTERIOR_MOVE_SPEED)
  })

  it('scales the zoom speed of orbit controls, not the speed of fly controls', async () => {
    controls = orbit()
    place(0, 2, 0)
    await frame(120)
    expect(controls.zoomSpeed).toBe(INTERIOR_ZOOM_SPEED)
    expect(controls.movementSpeed).toBeUndefined()
  })

  it('has the projection of the new near plane', async () => {
    place(0, 2, 0)
    await frame(120)
    const expected = new THREE.PerspectiveCamera(
      camera().fov,
      camera().aspect,
      INTERIOR_NEAR,
      camera().far
    )
    expect(camera().projectionMatrix.elements).toEqual(expected.projectionMatrix.elements)
  })

  it('restores the exact defaults after leaving', async () => {
    place(0, 2, 0)
    await frame(120)
    place(300, 5, 0)
    await frame(240)
    expect(camera().near).toBe(DEFAULT_NEAR)
    expect(controls?.movementSpeed).toBe(DEFAULT_MOVE_SPEED)
  })

  it('does not snap when the distance jumps: it reaches the interior in steps', async () => {
    place(0, 2, 0)
    const seen: number[] = []
    for (let i = 0; i < 40; i++) {
      await frame()
      seen.push(camera().near)
    }
    expect(seen[0]).toBeGreaterThan(INTERIOR_NEAR * 1.05)
    expect(seen[0]).toBeLessThan(DEFAULT_NEAR)
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeLessThanOrEqual(seen[i - 1] ?? 0)
    expect(seen.at(-1)).toBe(INTERIOR_NEAR)
    // No single frame closes most of the gap
    for (let i = 1; i < seen.length; i++) {
      expect((seen[i - 1] ?? 0) / (seen[i] ?? 1)).toBeLessThan(1.6)
    }
  })

  it('starts to follow in the frame after a jump, whenever the last reading was', async () => {
    for (let wait = 0; wait < 8; wait++) {
      place(200, 5, 200)
      await frame(240)
      await frame(wait)
      place(0, 2, 0)
      await frame()
      expect(camera().near).toBeLessThan(DEFAULT_NEAR * 0.99)
    }
  })

  it('gives the speeds to new controls at once when the mode switches', async () => {
    place(0, 2, 0)
    await frame(120)
    controls = orbit()
    await frame()
    expect(controls.zoomSpeed).toBe(INTERIOR_ZOOM_SPEED)
    controls = fly()
    await frame()
    expect(controls.movementSpeed).toBe(INTERIOR_MOVE_SPEED)
  })

  it('does not update the projection while nothing changes', async () => {
    await frame(30)
    const update = vi.spyOn(camera(), 'updateProjectionMatrix')
    await frame(60)
    expect(update).not.toHaveBeenCalled()
    place(0, 2, 0)
    await frame(120)
    update.mockClear()
    await frame(60)
    expect(update).not.toHaveBeenCalled()
  })

  it('updates the projection in steps, not every frame, while it moves', async () => {
    const update = vi.spyOn(camera(), 'updateProjectionMatrix')
    place(0, 2, 0)
    await frame(120)
    // From 0.1 to 0.02 is a factor 5: steps of 2 % are at most ~80, and far fewer frames move it
    expect(update.mock.calls.length).toBeGreaterThan(1)
    expect(update.mock.calls.length).toBeLessThan(60)
  })

  it('applies the interior values to a new camera at once', async () => {
    place(0, 2, 0)
    await frame(120)
    const another = new THREE.PerspectiveCamera(75, 1, 0.1, 10000)
    another.position.set(0, 2, 0)
    await act(async () => r3f.setState({ camera: another }))
    await frame()
    expect(another.near).toBe(INTERIOR_NEAR)
  })

  it('goes back to the defaults at once when there is no city', async () => {
    place(0, 2, 0)
    await frame(120)
    act(() => store().setEnvelopes(EMPTY_ENVELOPES))
    await frame()
    expect(camera().near).toBe(DEFAULT_NEAR)
    expect(controls?.movementSpeed).toBe(DEFAULT_MOVE_SPEED)
  })

  it('writes nothing to the store while the camera follows', async () => {
    const changes = vi.fn()
    const unsubscribe = useCanvasStore.subscribe(changes)
    place(0, 2, 0)
    await frame(120)
    unsubscribe()
    expect(changes).not.toHaveBeenCalled()
  })

  it('hands the camera back as it was made when it unmounts', async () => {
    place(0, 2, 0)
    await frame(120)
    await act(async () => root.render(null))
    expect(camera().near).toBe(DEFAULT_NEAR)
    expect(controls?.movementSpeed).toBe(DEFAULT_MOVE_SPEED)
  })
})

describe('nearestStructureDistance', () => {
  const index = buildEnvelopeIndex([BUILDING])

  it('is 0 on the surface and inside', () => {
    expect(nearestStructureDistance(index, { x: 0, y: 2, z: 0 })).toBe(0)
    expect(nearestStructureDistance(index, { x: 1.25, y: 4, z: 0 })).toBe(0)
  })

  it('is the distance to the box outside', () => {
    expect(nearestStructureDistance(index, { x: 4.25, y: 2, z: 0 })).toBeCloseTo(3)
  })

  it('is Infinity beyond reach and for an empty index', () => {
    expect(nearestStructureDistance(index, { x: 500, y: 0, z: 0 })).toBe(Infinity)
    expect(nearestStructureDistance(EMPTY_ENVELOPES, { x: 0, y: 0, z: 0 })).toBe(Infinity)
  })
})
