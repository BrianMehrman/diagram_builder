// @vitest-environment jsdom
import { StrictMode } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useSharedViewpointLink } from './useSharedViewpointLink'
import { useCanvasUrlSync } from '../../shared/hooks/useCanvasUrlSync'
import { encodeViewpointParam } from './shareLink'
import { useCanvasStore } from '../canvas/store'
import { useToastStore } from '../feedback'
import { useEdgeFilterStore } from '../canvas/edgeFilterStore'
import { DEFAULT_FILTER } from '../canvas/edgeFilter'
import type { Viewpoint } from '../../shared/types'

const viewpoint: Viewpoint = {
  id: 'viewpoint-1',
  name: 'Shared',
  cameraPosition: { x: 11, y: 22, z: 33 },
  cameraTarget: { x: 4, y: 5, z: 6 },
  filters: { lodLevel: 3 },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

function setLocationSearch(search: string): void {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...window.location, search, pathname: '/workspace/w1' },
  })
}

describe('useSharedViewpointLink', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
    useEdgeFilterStore.setState(useEdgeFilterStore.getInitialState(), true)
    useToastStore.setState({ toasts: [] })
    vi.spyOn(window.history, 'replaceState').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('applies the camera and level of detail of a valid link', () => {
    setLocationSearch(`?viewpoint=${encodeViewpointParam(viewpoint)}`)

    renderHook(() => useSharedViewpointLink())

    const state = useCanvasStore.getState()
    expect(state.camera.position).toEqual({ x: 11, y: 22, z: 33 })
    expect(state.camera.target).toEqual({ x: 4, y: 5, z: 6 })
    expect(state.lodLevel).toBe(3)
    expect(state.holdCameraForSharedLink).toBe(true)
  })

  it('sets the edge filter of the link, and its path outlives the load of the codebase', () => {
    useEdgeFilterStore.getState().showCodebase('before')
    const edges = { ...DEFAULT_FILTER, path: 'src/api', hideTests: true }
    setLocationSearch(`?viewpoint=${encodeViewpointParam({ ...viewpoint, filters: { edges } })}`)

    renderHook(() => useSharedViewpointLink(), { wrapper: StrictMode })
    useEdgeFilterStore.getState().showCodebase('linked')

    expect(useEdgeFilterStore.getState().filter).toEqual(edges)
  })

  it('leaves the edge filter alone for a link without one', () => {
    useEdgeFilterStore.getState().setPath('mine')
    setLocationSearch(`?viewpoint=${encodeViewpointParam(viewpoint)}`)

    renderHook(() => useSharedViewpointLink())

    expect(useEdgeFilterStore.getState().filter.path).toBe('mine')
  })

  it('does nothing when the link has no viewpoint', () => {
    setLocationSearch('?layout=city')

    renderHook(() => useSharedViewpointLink())

    expect(useCanvasStore.getState().holdCameraForSharedLink).toBe(false)
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })

  it('shows an error for a damaged link and leaves the camera alone', () => {
    setLocationSearch('?viewpoint=not-a-viewpoint')
    const before = useCanvasStore.getState().camera

    expect(() => renderHook(() => useSharedViewpointLink())).not.toThrow()

    expect(useCanvasStore.getState().camera).toEqual(before)
    expect(useCanvasStore.getState().holdCameraForSharedLink).toBe(false)
    const toasts = useToastStore.getState().toasts
    expect(toasts).toHaveLength(1)
    expect(toasts[0]?.type).toBe('error')
  })

  it('wins over the camera in the address, when used after useCanvasUrlSync', () => {
    setLocationSearch(`?cx=1&cy=1&cz=1&tx=2&ty=2&tz=2&viewpoint=${encodeViewpointParam(viewpoint)}`)

    renderHook(() => {
      useCanvasUrlSync()
      useSharedViewpointLink()
    })

    expect(useCanvasStore.getState().camera.position).toEqual({ x: 11, y: 22, z: 33 })
    expect(useCanvasStore.getState().camera.target).toEqual({ x: 4, y: 5, z: 6 })
  })

  it('applies a link once even when the effect runs twice', () => {
    setLocationSearch('?viewpoint=damaged')

    renderHook(() => useSharedViewpointLink(), { wrapper: StrictMode })

    expect(useToastStore.getState().toasts).toHaveLength(1)
  })
})
