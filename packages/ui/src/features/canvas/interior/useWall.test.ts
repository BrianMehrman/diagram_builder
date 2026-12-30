// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { MEMBRANE_REACH, membraneCrossFade } from './membraneCrossFade'
import { useMembrane } from './membraneStore'
import { useCanvasStore } from '../store'
import { useWall } from './useWall'

const fadeAt = (distance: number) => {
  const { interiorFade, wallOpacity } = membraneCrossFade(distance)
  return { interior: interiorFade, wall: wallOpacity }
}

/** Does a ray through the middle of a mesh hit it, with the raycast the wall gives it? */
function isHit(raycast: THREE.Mesh['raycast']): boolean {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial())
  mesh.raycast = raycast
  mesh.updateMatrixWorld(true)
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 0, 5), new THREE.Vector3(0, 0, -1))
  return ray.intersectObject(mesh).length > 0
}

describe('useWall', () => {
  beforeEach(() => {
    useMembrane.getState().clear()
    useCanvasStore.getState().reset()
  })

  it('is a solid wall that the pointer meets, for a structure the camera is not near', () => {
    const { result } = renderHook(() => useWall('far'))
    expect(result.current.opacity).toBe(1)
    expect(result.current.isFading).toBe(false)
    expect(isHit(result.current.raycast)).toBe(true)
  })

  it('fades with the membrane, and takes clicks until it has faded', () => {
    const { result } = renderHook(() => useWall('near'))
    act(() => useMembrane.getState().update(new Map([['near', fadeAt(MEMBRANE_REACH - 0.2)]])))
    expect(result.current.isFading).toBe(true)
    expect(result.current.opacity).toBeLessThan(1)
    expect(isHit(result.current.raycast)).toBe(true)
  })

  it('lets the pointer through a wall that has faded: the room behind it takes the click', () => {
    const { result } = renderHook(() => useWall('near'))
    act(() => useMembrane.getState().update(new Map([['near', fadeAt(0)]])))
    expect(isHit(result.current.raycast)).toBe(false)
  })

  it('only follows its own structure', () => {
    const { result } = renderHook(() => useWall('mine'))
    act(() => useMembrane.getState().update(new Map([['other', fadeAt(0)]])))
    expect(result.current.opacity).toBe(1)
  })

  it('is see-through in x-ray mode, far from any interior, and still takes clicks', () => {
    const { result } = renderHook(() => useWall('far'))
    act(() => useCanvasStore.getState().toggleXRay())
    expect(result.current.opacity).toBe(useCanvasStore.getState().xrayOpacity)
    expect(result.current.isFading).toBe(true)
    expect(isHit(result.current.raycast)).toBe(true)
    act(() => useCanvasStore.getState().toggleXRay())
    expect(result.current.opacity).toBe(1)
  })

  it('in x-ray mode, a wall that shows its interior lets the click through to the rooms', () => {
    const { result } = renderHook(() => useWall('near'))
    act(() => useCanvasStore.getState().toggleXRay())
    act(() => useMembrane.getState().update(new Map([['near', fadeAt(0)]])))
    expect(isHit(result.current.raycast)).toBe(false)
  })
})
