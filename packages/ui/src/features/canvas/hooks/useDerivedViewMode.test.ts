// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useCanvasStore } from '../store'
import { buildEnvelopeIndex } from './structureEnvelopes'
import { VIEW_MODE_INTERVAL_S, syncViewMode, useDerivedViewMode } from './useDerivedViewMode'
import type { DistrictLayout } from '../layout/types'
import type { IVMGraph, IVMNode } from '../../../shared/types'

// The hook runs inside the canvas; here the frames are driven by hand
let frame: ((state: { clock: { elapsedTime: number } }) => void) | null = null
vi.mock('@react-three/fiber', () => ({
  useFrame: (callback: typeof frame) => {
    frame = callback
  },
}))

const TOWER = { id: 'tower', min: { x: 8, y: 0, z: 17 }, max: { x: 12, y: 10, z: 23 } }
const at = (x: number, y: number, z: number) => ({
  position: { x, y, z },
  target: { x: 10, y: 5, z: 20 },
})
const tick = (seconds: number) => frame?.({ clock: { elapsedTime: seconds } })

beforeEach(() => {
  frame = null
  useCanvasStore.getState().reset()
})

describe('syncViewMode', () => {
  it('reads the camera against the envelopes', () => {
    const store = useCanvasStore.getState()
    store.setEnvelopes(buildEnvelopeIndex([TOWER]))
    store.setCamera(at(11.5, 5, 20))
    syncViewMode()
    expect(useCanvasStore.getState().viewMode).toBe('building')
    store.setCamera(at(10, 5, 20))
    syncViewMode()
    expect(useCanvasStore.getState().viewMode).toBe('cell')
    store.setCamera(at(10, 50, 20))
    syncViewMode()
    expect(useCanvasStore.getState().viewMode).toBe('city')
  })

  it('is always city for a layout other than the city, even inside an envelope', () => {
    const store = useCanvasStore.getState()
    store.setEnvelopes(buildEnvelopeIndex([TOWER]))
    store.setCamera(at(10, 5, 20))
    store.setActiveLayout('basic3d')
    syncViewMode()
    expect(useCanvasStore.getState().viewMode).toBe('city')
  })

  it('writes to the store only when the value changes', () => {
    const store = useCanvasStore.getState()
    store.setEnvelopes(buildEnvelopeIndex([TOWER]))
    store.setCamera(at(10, 5, 20))
    syncViewMode()
    const listener = vi.fn()
    const unsubscribe = useCanvasStore.subscribe(listener)
    syncViewMode()
    syncViewMode()
    unsubscribe()
    expect(listener).not.toHaveBeenCalled()
  })
})

const node = (id: string): IVMNode => ({
  id,
  type: 'class',
  metadata: { label: id, path: `${id}.ts`, properties: {} },
  lod: 1,
  position: { x: 0, y: 0, z: 0 },
})
const graph = { nodes: [node('A')], edges: [] } as unknown as IVMGraph
const districts = [
  {
    id: 'd',
    blocks: [
      {
        position: { x: 0, y: 0, z: 0 },
        children: [{ nodeId: 'A', localPosition: { x: 0, y: 0, z: 0 } }],
      },
    ],
  },
] as unknown as DistrictLayout[]

describe('useDerivedViewMode', () => {
  it('publishes the envelopes of the layout and takes them back when the city goes', () => {
    const { unmount } = renderHook(() => useDerivedViewMode(districts, graph))
    const envelope = useCanvasStore.getState().envelopes.byId.get('A')
    expect(envelope?.min.y).toBe(0)
    expect(envelope?.max.y).toBeGreaterThan(0)

    useCanvasStore.getState().setDerivedViewMode('building')
    unmount()
    expect(useCanvasStore.getState().envelopes.byId.size).toBe(0)
    expect(useCanvasStore.getState().viewMode).toBe('city')
  })

  it('follows the camera once per interval, not once per frame', () => {
    renderHook(() => useDerivedViewMode(districts, graph))
    const store = useCanvasStore.getState()
    tick(1)
    store.setCamera(at(0, 0.5, 0))
    tick(1 + VIEW_MODE_INTERVAL_S / 2)
    expect(useCanvasStore.getState().viewMode).toBe('city')
    tick(1 + VIEW_MODE_INTERVAL_S * 1.1)
    expect(useCanvasStore.getState().viewMode).not.toBe('city')
  })
})
