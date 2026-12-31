// @vitest-environment jsdom
/**
 * useCanvasUrlSync Tests
 *
 * Tests for two-way sync between URL query params and canvas store state.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useCanvasUrlSync } from './useCanvasUrlSync'
import { useCanvasStore } from '../../features/canvas/store'
import { useEdgeFilterStore } from '../../features/canvas/edgeFilterStore'
import { DEFAULT_FILTER } from '../../features/canvas/edgeFilter'

describe('useCanvasUrlSync', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    useCanvasStore.getState().reset()
    useEdgeFilterStore.setState(useEdgeFilterStore.getInitialState(), true)
    useCanvasStore.getState().setActiveLayout('city') // explicit reset — store reset includes activeLayout but be explicit for clarity

    vi.spyOn(window.history, 'replaceState').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  function setLocationSearch(search: string): void {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, search, pathname: '/canvas' },
    })
  }

  // -------------------------------------------------------------------------
  // Mount: reading URL into store
  // -------------------------------------------------------------------------

  it('applies layout=basic3d from URL on mount', () => {
    setLocationSearch('?layout=basic3d')

    renderHook(() => useCanvasUrlSync())

    expect(useCanvasStore.getState().activeLayout).toBe('basic3d')
  })

  it('applies layout=city from URL on mount', () => {
    // Set to basic3d first so we can detect the reset
    useCanvasStore.getState().setActiveLayout('basic3d')
    setLocationSearch('?layout=city')

    renderHook(() => useCanvasUrlSync())

    expect(useCanvasStore.getState().activeLayout).toBe('city')
  })

  it('applies camera position from URL on mount', () => {
    setLocationSearch('?cx=10.00&cy=20.00&cz=30.00')

    renderHook(() => useCanvasUrlSync())

    const { position } = useCanvasStore.getState().camera
    expect(position.x).toBeCloseTo(10)
    expect(position.y).toBeCloseTo(20)
    expect(position.z).toBeCloseTo(30)
  })

  it('applies camera target from URL on mount', () => {
    setLocationSearch('?tx=1.00&ty=2.00&tz=3.00')

    renderHook(() => useCanvasUrlSync())

    const { target } = useCanvasStore.getState().camera
    expect(target.x).toBeCloseTo(1)
    expect(target.y).toBeCloseTo(2)
    expect(target.z).toBeCloseTo(3)
  })

  it('ignores invalid layout value and keeps default', () => {
    setLocationSearch('?layout=invalid')

    renderHook(() => useCanvasUrlSync())

    expect(useCanvasStore.getState().activeLayout).toBe('city')
  })

  it('ignores non-finite camera values and leaves position unchanged', () => {
    setLocationSearch('?cx=NaN&cy=abc&cz=30.00')
    const defaultPosition = useCanvasStore.getState().camera.position

    renderHook(() => useCanvasUrlSync())

    const { position } = useCanvasStore.getState().camera
    expect(position.x).toBe(defaultPosition.x)
    expect(position.y).toBe(defaultPosition.y)
  })

  it('does not apply partial camera position (requires all three components)', () => {
    setLocationSearch('?cx=10.00&cy=20.00') // missing cz
    const defaultPosition = useCanvasStore.getState().camera.position

    renderHook(() => useCanvasUrlSync())

    const { position } = useCanvasStore.getState().camera
    expect(position.x).toBe(defaultPosition.x)
    expect(position.y).toBe(defaultPosition.y)
    expect(position.z).toBe(defaultPosition.z)
  })

  // -------------------------------------------------------------------------
  // Skin: the URL wins, then the last choice
  // -------------------------------------------------------------------------

  it.each([
    ['?skin=gardener', 'architect', 'gardener'],
    ['?skin=architect', 'gardener', 'architect'],
    ['', 'gardener', 'gardener'],
    ['?skin=castle', 'gardener', 'gardener'],
    ['', 'castle', 'architect'],
  ])('with "%s" and "%s" remembered, shows %s', (search, remembered, expected) => {
    localStorage.setItem('diagram-builder:skin', remembered)
    setLocationSearch(search)

    renderHook(() => useCanvasUrlSync())

    expect(useCanvasStore.getState().activeSkin).toBe(expected)
    expect(localStorage.getItem('diagram-builder:skin')).toBe(remembered)
  })

  it('writes the skin to the URL', () => {
    setLocationSearch('')
    renderHook(() => useCanvasUrlSync())
    act(() => useCanvasStore.getState().setActiveSkin('gardener'))
    act(() => void vi.advanceTimersByTime(500))
    const url = vi.mocked(window.history.replaceState).mock.calls[0]?.[2]
    expect(url).toContain('skin=gardener')
  })

  // -------------------------------------------------------------------------
  // State change: writing to URL
  // -------------------------------------------------------------------------

  it('calls history.replaceState after debounce when layout changes', () => {
    setLocationSearch('')
    renderHook(() => useCanvasUrlSync())

    act(() => {
      useCanvasStore.getState().setActiveLayout('basic3d')
    })

    // Not called yet (debounce pending)
    expect(window.history.replaceState).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(500)
    })

    expect(window.history.replaceState).toHaveBeenCalledOnce()
    const url = (window.history.replaceState as ReturnType<typeof vi.fn>).mock.calls[0][2] as string
    expect(url).toContain('layout=basic3d')
  })

  it('includes cx in URL after camera position change', () => {
    setLocationSearch('')
    renderHook(() => useCanvasUrlSync())

    act(() => {
      useCanvasStore.getState().setCameraPosition({ x: 50, y: 25, z: 10 })
    })

    act(() => {
      vi.advanceTimersByTime(500)
    })

    const url = (window.history.replaceState as ReturnType<typeof vi.fn>).mock.calls[0][2] as string
    expect(url).toContain('cx=50.00')
    expect(url).toContain('cy=25.00')
    expect(url).toContain('cz=10.00')
  })

  it('debounces multiple rapid changes into a single replaceState call', () => {
    setLocationSearch('')
    renderHook(() => useCanvasUrlSync())

    act(() => {
      useCanvasStore.getState().setActiveLayout('basic3d')
      useCanvasStore.getState().setCameraPosition({ x: 1, y: 2, z: 3 })
      useCanvasStore.getState().setCameraPosition({ x: 4, y: 5, z: 6 })
    })

    act(() => {
      vi.advanceTimersByTime(500)
    })

    expect(window.history.replaceState).toHaveBeenCalledOnce()
  })

  it('does not call replaceState before debounce window elapses', () => {
    setLocationSearch('')
    renderHook(() => useCanvasUrlSync())

    act(() => {
      useCanvasStore.getState().setActiveLayout('basic3d')
    })

    act(() => {
      vi.advanceTimersByTime(499)
    })

    expect(window.history.replaceState).not.toHaveBeenCalled()
  })

  it('includes camera target in URL after setCameraTarget', () => {
    setLocationSearch('')
    renderHook(() => useCanvasUrlSync())

    act(() => {
      useCanvasStore.getState().setCameraTarget({ x: 7, y: 8, z: 9 })
    })

    act(() => {
      vi.advanceTimersByTime(500)
    })

    const url = (window.history.replaceState as ReturnType<typeof vi.fn>).mock.calls[0][2] as string
    expect(url).toContain('tx=7.00')
    expect(url).toContain('ty=8.00')
    expect(url).toContain('tz=9.00')
  })

  it('cleans up subscription and timer on unmount', () => {
    setLocationSearch('')
    const { unmount } = renderHook(() => useCanvasUrlSync())

    act(() => {
      useCanvasStore.getState().setActiveLayout('basic3d')
    })

    // Unmount before debounce fires
    unmount()

    act(() => {
      vi.advanceTimersByTime(500)
    })

    expect(window.history.replaceState).not.toHaveBeenCalled()
  })

  // -------------------------------------------------------------------------
  // The edge filter
  // -------------------------------------------------------------------------

  const writtenUrl = () => vi.mocked(window.history.replaceState).mock.calls.at(-1)?.[2] as string
  const wait = () => act(() => void vi.advanceTimersByTime(500))

  it('writes a change of the filter, and reads the same filter from that URL', () => {
    setLocationSearch('')
    const first = renderHook(() => useCanvasUrlSync())
    act(() => {
      const filters = useEdgeFilterStore.getState()
      filters.toggleKind('imports')
      filters.toggleHideTests()
      filters.toggleHideUncertain()
      filters.setDirection('in')
      filters.setPath('packages/a & b#1')
    })
    wait()
    const written = useEdgeFilterStore.getState().filter
    first.unmount()

    useEdgeFilterStore.setState(useEdgeFilterStore.getInitialState(), true)
    setLocationSearch(new URL(writtenUrl(), 'http://localhost').search)
    renderHook(() => useCanvasUrlSync())

    expect(useEdgeFilterStore.getState().filter).toEqual(written)
  })

  it('writes no filter parameter for the default filter', () => {
    setLocationSearch('')
    renderHook(() => useCanvasUrlSync())
    act(() => useEdgeFilterStore.getState().toggleHideTests())
    act(() => useEdgeFilterStore.getState().toggleHideTests())
    act(() => useCanvasStore.getState().setActiveLayout('basic3d'))
    wait()

    const params = new URL(writtenUrl(), 'http://localhost').searchParams
    for (const name of ['hide', 'dir', 'touch']) expect(params.has(name)).toBe(false)
  })

  it('leaves the filter as it is when the URL has none', () => {
    useEdgeFilterStore.getState().toggleHideTests()
    setLocationSearch('?layout=city')

    renderHook(() => useCanvasUrlSync())

    expect(useEdgeFilterStore.getState().filter.hideTests).toBe(true)
  })

  it('keeps the path from the URL when the codebase loads after another one was shown', () => {
    useEdgeFilterStore.getState().showCodebase('before')
    setLocationSearch('?touch=packages%2Fapi')

    renderHook(() => useCanvasUrlSync())
    act(() => useEdgeFilterStore.getState().showCodebase('linked'))

    expect(useEdgeFilterStore.getState().filter.path).toBe('packages/api')
  })

  it('does not remember the filter in the browser', () => {
    setLocationSearch('?touch=src&hide=tests')
    renderHook(() => useCanvasUrlSync())
    act(() => useEdgeFilterStore.getState().toggleKind('calls'))
    wait()

    expect(Object.values({ ...localStorage }).join()).not.toContain('src')
    useEdgeFilterStore.getState().resetFilter()
    setLocationSearch('')
    renderHook(() => useCanvasUrlSync())
    expect(useEdgeFilterStore.getState().filter).toEqual(DEFAULT_FILTER)
  })
})
