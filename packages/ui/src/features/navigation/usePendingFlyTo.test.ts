// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useCanvasStore } from '../canvas/store'
import { buildEnvelopeIndex } from '../canvas/hooks/structureEnvelopes'
import { interiorGraph, toRealisticParseResult } from '../canvas/interior/interiorFixtures'
import { useCameraFlight } from './useCameraFlight'
import { usePendingFlyTo } from './usePendingFlyTo'

const store = () => useCanvasStore.getState()

describe('usePendingFlyTo', () => {
  beforeEach(() => {
    store().reset()
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query }))
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    store().reset()
  })

  it('asks for the flight without a place for a method, and clears the request', () => {
    const flyToNode = vi.fn()
    store().setLayoutPositions(new Map([['Trio', { x: 4, y: 0, z: 4 }]]))
    renderHook(() => usePendingFlyTo(flyToNode))
    act(() => store().requestFlyToNode('Trio.open'))
    expect(flyToNode).toHaveBeenCalledWith('Trio.open', undefined)
    expect(store().pendingFlyToNodeId).toBeNull()
  })

  it('hands over the place of a node that has one', () => {
    const flyToNode = vi.fn()
    store().setLayoutPositions(new Map([['Trio', { x: 4, y: 0, z: 4 }]]))
    renderHook(() => usePendingFlyTo(flyToNode))
    act(() => store().requestFlyToNode('Trio'))
    expect(flyToNode).toHaveBeenCalledWith('Trio', { x: 4, y: 0, z: 4 })
  })

  it('moves the camera inside the class for a method, and not at all for a node without a place', () => {
    store().setParseResult(toRealisticParseResult(interiorGraph))
    const envelope = {
      min: { x: 10, y: 0, z: 10 },
      max: { x: 14, y: 6, z: 14 },
    }
    store().setEnvelopes(buildEnvelopeIndex([{ id: 'Trio', ...envelope }]))
    renderHook(() => usePendingFlyTo(useCameraFlight().flyToNode))
    const before = store().camera.position
    act(() => store().requestFlyToNode('nowhere'))
    expect(store().camera.position).toEqual(before)
    expect(store().pendingFlyToNodeId).toBeNull()
    act(() => store().requestFlyToNode('Trio.open'))
    const { position } = store().camera
    expect(position.x).toBeGreaterThan(envelope.min.x)
    expect(position.x).toBeLessThan(envelope.max.x)
    expect(store().selectedNodeId).toBe('Trio.open')
    expect(store().pendingFlyToNodeId).toBeNull()
  })
})
