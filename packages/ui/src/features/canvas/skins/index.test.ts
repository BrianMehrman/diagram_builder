import { describe, it, expect, beforeEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { skins, architectSkin, useSkin } from './index'
import { useCanvasStore } from '../store'

describe('skin registry', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
  })

  it('architect skin exposes all five slots', () => {
    expect(architectSkin.id).toBe('architect')
    for (const slot of ['Structures', 'Overhead', 'Underground', 'Atmosphere', 'Ground'] as const) {
      expect(architectSkin[slot]).toBeTypeOf('function')
    }
  })

  it('every SkinId resolves to a registered skin', () => {
    expect(skins.architect).toBe(architectSkin)
    expect(skins.gardener).toBeDefined()
  })

  it('useSkin returns the architect skin by default', () => {
    const { result } = renderHook(() => useSkin())
    expect(result.current).toBe(architectSkin)
  })

  it('useSkin follows activeSkin', () => {
    // Both ids share one skin until 13-9, so give gardener its own object here
    const registered = skins.gardener
    skins.gardener = { ...architectSkin, id: 'gardener' }
    try {
      const { result } = renderHook(() => useSkin())
      act(() => useCanvasStore.getState().setActiveSkin('gardener'))
      expect(result.current).toBe(skins.gardener)
      expect(result.current).not.toBe(architectSkin)
    } finally {
      skins.gardener = registered
    }
  })
})
