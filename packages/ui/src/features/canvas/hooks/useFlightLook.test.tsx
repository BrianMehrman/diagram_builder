/**
 * A flight in fly mode turns the camera toward its target (review of 13-13): fly controls only
 * move the camera. The real react-three-fiber runs; only the graphics card is replaced.
 */

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import * as THREE from 'three'
import { useCanvasStore, type ControlMode } from '../store'
import { renderer } from '../skins/conformanceHarness'
import { useCameraFlight } from '../../navigation/useCameraFlight'
import { buildEnvelopeIndex } from './structureEnvelopes'
import { useFlightLook } from './flightLook'
import { lookQuaternion, useFlightLookTurn } from './useFlightLook'
import { interiorGraph, toRealisticParseResult } from '../interior/interiorFixtures'

const store = () => useCanvasStore.getState()

let fly: ReturnType<typeof useCameraFlight>
function Probe({ mode }: { mode: ControlMode }) {
  fly = useCameraFlight()
  useFlightLookTurn(mode)
  return null
}

let root: ReconcilerRoot<HTMLCanvasElement>
let r3f: RootStore
let time = 1
let rafs: FrameRequestCallback[] = []
let clock = 0

const frame = (count = 1) =>
  act(async () => {
    for (let i = 0; i < count; i++) r3f.getState().advance((time += 16) / 1000)
  })

async function mount(mode: ControlMode) {
  await act(async () => {
    r3f = root.render(<Probe mode={mode} />)
    return Promise.resolve()
  })
  await frame()
}

const TARGET = { x: 10, y: 2, z: -30 }

describe('useFlightLookTurn', () => {
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    store().reset()
    useFlightLook.getState().clear()
    time = 1
    clock = 0
    rafs = []
    vi.spyOn(performance, 'now').mockImplementation(() => clock)
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => rafs.push(callback))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query }))
    root = createRoot(document.createElement('canvas'))
    await root.configure({
      gl: renderer,
      frameloop: 'never',
      size: { width: 100, height: 100, top: 0, left: 0 },
    })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    useFlightLook.getState().clear()
    store().reset()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  /** Runs the animation of the flight to its end, a frame of the page after each step of time */
  async function runFlight() {
    for (let step = 0; step < 100 && rafs.length > 0; step++) {
      clock += 50
      const callbacks = rafs
      rafs = []
      act(() => callbacks.forEach((callback) => callback(clock)))
      await frame()
    }
  }

  const fromHere = () => {
    store().setCamera({ position: { x: 0, y: 5, z: 20 }, target: { x: 0, y: 0, z: 0 } })
    r3f.getState().camera.position.set(0, 5, 20)
  }

  it('looks at the target during and at the end of a flight in fly mode', async () => {
    await mount('fly')
    fromHere()
    const { camera } = r3f.getState()
    camera.lookAt(0, 0, 0)
    act(() => fly.flyToView({ position: { x: 0, y: 4, z: -10 }, target: TARGET }))
    await runFlight()
    expect(store().isFlying).toBe(false)
    const toTarget = new THREE.Vector3(TARGET.x, TARGET.y, TARGET.z)
      .sub(camera.position)
      .normalize()
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)
    expect(forward.dot(toTarget)).toBeGreaterThan(0.9999)
  })

  it('turns smoothly and not at once while the flight lasts', async () => {
    await mount('fly')
    fromHere()
    const { camera } = r3f.getState()
    camera.lookAt(0, 0, 0)
    const start = camera.quaternion.clone()
    act(() => fly.flyToView({ position: { x: 0, y: 4, z: -10 }, target: TARGET }))
    clock += 100
    const callbacks = rafs
    rafs = []
    act(() => callbacks.forEach((callback) => callback(clock)))
    await frame()
    const wantedNow = lookQuaternion(store().camera.position, TARGET)!
    const turned = camera.quaternion.angleTo(start)
    expect(turned).toBeGreaterThan(0)
    expect(turned).toBeLessThan(start.angleTo(wantedNow))
  })

  it('looks at the target at once after an instant flight (reduced motion)', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query }))
    await mount('fly')
    fromHere()
    const { camera } = r3f.getState()
    camera.lookAt(0, 0, 0)
    act(() => fly.flyToView({ position: { x: 0, y: 4, z: -10 }, target: TARGET }))
    await frame()
    const toTarget = new THREE.Vector3(TARGET.x, TARGET.y, TARGET.z)
      .sub(camera.position)
      .normalize()
    expect(
      new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).dot(toTarget)
    ).toBeGreaterThan(0.9999)
  })

  it('turns the camera of nobody when no flight runs, and leaves it to the person after one', async () => {
    await mount('fly')
    fromHere()
    const { camera } = r3f.getState()
    camera.lookAt(0, 0, 0)
    const before = camera.quaternion.clone()
    // The store's target moves (framing the city, a shared link): no flight, no turn
    act(() => store().setCameraTarget(TARGET))
    await frame(3)
    expect(camera.quaternion.angleTo(before)).toBeLessThan(1e-6)
    // After a flight the camera is steered freely
    act(() => fly.flyToView({ position: { x: 0, y: 4, z: -10 }, target: TARGET }))
    await runFlight()
    camera.rotateY(0.5)
    const steered = camera.quaternion.clone()
    await frame(3)
    expect(camera.quaternion.angleTo(steered)).toBeLessThan(1e-6)
  })

  it('does not turn the camera in orbit mode, and keeps no request for a later switch', async () => {
    await mount('orbit')
    fromHere()
    const { camera } = r3f.getState()
    camera.lookAt(0, 0, 0)
    const before = camera.quaternion.clone()
    act(() => fly.flyToView({ position: { x: 0, y: 4, z: -10 }, target: TARGET }))
    await runFlight()
    expect(camera.quaternion.angleTo(before)).toBeLessThan(1e-6)
    expect(useFlightLook.getState().target).toBeNull()
    // Switching to fly right after the flight turns nothing: the request is over
    await mount('fly')
    await frame(3)
    expect(camera.quaternion.angleTo(before)).toBeLessThan(1e-6)
  })

  it('leaves the camera as it is when the flight is cancelled', async () => {
    await mount('fly')
    fromHere()
    const { camera } = r3f.getState()
    camera.lookAt(0, 0, 0)
    act(() => fly.flyToView({ position: { x: 0, y: 4, z: -10 }, target: TARGET }))
    clock += 300
    const callbacks = rafs
    rafs = []
    act(() => callbacks.forEach((callback) => callback(clock)))
    await frame()
    act(() => fly.cancelFlight())
    const stopped = camera.quaternion.clone()
    await frame(5)
    expect(camera.quaternion.angleTo(stopped)).toBeLessThan(1e-6)
    expect(useFlightLook.getState().target).toBeNull()
  })

  it('ends a flight to a method looking at it, from inside its class', async () => {
    store().setParseResult(toRealisticParseResult(interiorGraph))
    store().setEnvelopes(
      buildEnvelopeIndex([{ id: 'Trio', min: { x: 10, y: 0, z: 10 }, max: { x: 14, y: 6, z: 14 } }])
    )
    await mount('fly')
    fromHere()
    r3f.getState().camera.lookAt(0, 0, 0)
    act(() => fly.flyToNode('Trio.open'))
    await runFlight()
    const { camera } = r3f.getState()
    const { position, target } = store().camera
    expect(position.z).toBeLessThan(14)
    expect(position.z).toBeGreaterThan(13.5)
    const toTarget = new THREE.Vector3(target.x, target.y, target.z)
      .sub(camera.position)
      .normalize()
    expect(
      new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).dot(toTarget)
    ).toBeGreaterThan(0.9999)
  })
})
