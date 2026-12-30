// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { skins, architectSkin, gardenerSkin, useSkin } from './index'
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
    expect(skins.gardener).toBe(gardenerSkin)
  })

  it('useSkin returns the architect skin by default', () => {
    const { result } = renderHook(() => useSkin())
    expect(result.current).toBe(architectSkin)
  })

  it('useSkin follows activeSkin', () => {
    const { result } = renderHook(() => useSkin())
    act(() => useCanvasStore.getState().setActiveSkin('gardener'))
    expect(result.current).toBe(gardenerSkin)
  })
})

describe('visibility legend texts', () => {
  it('each skin says what the method colours are drawn on', () => {
    expect(architectSkin.texts.visibility).toEqual({
      title: 'Method Visibility',
      where: 'Floors and rooms',
      constructorLabel: 'Constructor (rooms only)',
    })
    expect(gardenerSkin.texts.visibility).toEqual({
      title: 'Method Visibility',
      where: 'Leaf clusters inside a tree',
      constructorLabel: 'Constructor',
    })
  })
})
