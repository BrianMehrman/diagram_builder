// @vitest-environment jsdom
/**
 * useTransitMapStyle Tests
 *
 * Tests the transit map building style hook:
 * - Returns normal opacity when transit map mode is off
 * - Returns 0.15 opacity when transit map mode is on
 * - Toggle off restores normal immediately
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useCanvasStore } from '../store'
import { useTransitMapStyle } from './useTransitMapStyle'

describe('useTransitMapStyle', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
  })

  it('returns opacity 1.0 and transparent false when transit map is off', () => {
    const { result } = renderHook(() => useTransitMapStyle())

    expect(result.current.opacity).toBe(1.0)
    expect(result.current.transparent).toBe(false)
  })

  it('returns opacity 0.15 and transparent true when transit map is on', () => {
    act(() => {
      useCanvasStore.getState().toggleTransitMapMode()
    })

    const { result } = renderHook(() => useTransitMapStyle())

    expect(result.current.opacity).toBe(0.15)
    expect(result.current.transparent).toBe(true)
  })

  it('restores normal when toggled off', () => {
    // Toggle on
    act(() => {
      useCanvasStore.getState().toggleTransitMapMode()
    })

    const { result } = renderHook(() => useTransitMapStyle())
    expect(result.current.opacity).toBe(0.15)

    // Toggle off
    act(() => {
      useCanvasStore.getState().toggleTransitMapMode()
    })

    expect(result.current.opacity).toBe(1.0)
    expect(result.current.transparent).toBe(false)
  })
})
