/**
 * Canvas Store Tests
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { act } from '@testing-library/react'
import type { ParseResult } from '@diagram-builder/core'
import { useCanvasStore, initialState } from './store'

describe('useCanvasStore', () => {
  beforeEach(() => {
    // Reset store before each test
    useCanvasStore.getState().reset()
  })

  it('has default camera state', () => {
    const { camera } = useCanvasStore.getState()

    expect(camera.position).toEqual({ x: 0, y: 5, z: 10 })
    expect(camera.target).toEqual({ x: 0, y: 0, z: 0 })
    expect(camera.zoom).toBe(1)
  })

  it('sets camera state partially', () => {
    useCanvasStore.getState().setCamera({ zoom: 1.5 })

    const { camera } = useCanvasStore.getState()
    expect(camera.zoom).toBe(1.5)
    expect(camera.position).toEqual({ x: 0, y: 5, z: 10 }) // Unchanged
  })

  // City settings tests
  describe('citySettings', () => {
    describe('setHeightEncoding', () => {
      it.each(['methodCount', 'dependencies', 'loc', 'complexity', 'churn'] as const)(
        'sets heightEncoding to %s',
        (encoding) => {
          useCanvasStore.getState().setHeightEncoding(encoding)
          expect(useCanvasStore.getState().citySettings.heightEncoding).toBe(encoding)
        }
      )
    })

    describe('toggleTransitMapMode', () => {
      it('toggles transitMapMode from false to true', () => {
        useCanvasStore.getState().toggleTransitMapMode()
        expect(useCanvasStore.getState().citySettings.transitMapMode).toBe(true)
      })
    })

    describe('toggleAtmosphereOverlay', () => {
      it.each(['cranes', 'smog', 'lighting', 'deprecated'] as const)(
        'toggles %s overlay on',
        (key) => {
          useCanvasStore.getState().toggleAtmosphereOverlay(key)
          expect(useCanvasStore.getState().citySettings.atmosphereOverlays[key]).toBe(true)
        }
      )

      it('does not affect other overlays', () => {
        useCanvasStore.getState().toggleAtmosphereOverlay('smog')
        const { atmosphereOverlays } = useCanvasStore.getState().citySettings
        expect(atmosphereOverlays.smog).toBe(true)
        expect(atmosphereOverlays.cranes).toBe(false)
        expect(atmosphereOverlays.lighting).toBe(false)
        expect(atmosphereOverlays.deprecated).toBe(false)
      })
    })

    describe('toggleEdgeTierVisibility', () => {
      it.each(['crossDistrict', 'inheritance'] as const)(
        'toggles %s off (default is true)',
        (key) => {
          useCanvasStore.getState().toggleEdgeTierVisibility(key)
          expect(useCanvasStore.getState().citySettings.edgeTierVisibility[key]).toBe(false)
        }
      )

      it('does not affect other edge tiers', () => {
        useCanvasStore.getState().toggleEdgeTierVisibility('inheritance')
        const { edgeTierVisibility } = useCanvasStore.getState().citySettings
        expect(edgeTierVisibility.inheritance).toBe(false)
        expect(edgeTierVisibility.crossDistrict).toBe(true)
      })
    })

    describe('selector isolation (AC-7)', () => {
      it('changing transitMapMode does not alter layoutPositions reference', () => {
        const positionsBefore = useCanvasStore.getState().layoutPositions
        useCanvasStore.getState().toggleTransitMapMode()
        const positionsAfter = useCanvasStore.getState().layoutPositions
        expect(positionsAfter).toBe(positionsBefore)
      })

      it('changing heightEncoding does not alter other citySettings fields', () => {
        useCanvasStore.getState().toggleAtmosphereOverlay('cranes')
        useCanvasStore.getState().setHeightEncoding('loc')
        const { citySettings } = useCanvasStore.getState()
        expect(citySettings.heightEncoding).toBe('loc')
        expect(citySettings.atmosphereOverlays.cranes).toBe(true)
      })
    })

    describe('reset', () => {
      it('resets all citySettings to defaults', () => {
        useCanvasStore.getState().setHeightEncoding('complexity')
        useCanvasStore.getState().toggleTransitMapMode()
        useCanvasStore.getState().toggleAtmosphereOverlay('cranes')
        useCanvasStore.getState().toggleAtmosphereOverlay('smog')
        useCanvasStore.getState().toggleEdgeTierVisibility('crossDistrict')

        useCanvasStore.getState().reset()

        const { citySettings } = useCanvasStore.getState()
        expect(citySettings.heightEncoding).toBe('methodCount')
        expect(citySettings.transitMapMode).toBe(false)
        expect(citySettings.atmosphereOverlays).toEqual({
          cranes: false,
          smog: false,
          lighting: false,
          deprecated: false,
        })
        expect(citySettings.edgeTierVisibility).toEqual({
          crossDistrict: true,
          inheritance: true,
        })
      })
    })

    // ── Story 11-10: Underground settings ────────────────────────────
    describe('undergroundVisible (Story 11-10)', () => {
      it('toggleUndergroundVisible toggles from false to true', () => {
        useCanvasStore.getState().toggleUndergroundVisible()
        expect(useCanvasStore.getState().citySettings.undergroundVisible).toBe(true)
      })

      it('does not affect other citySettings fields', () => {
        useCanvasStore.getState().toggleUndergroundVisible()
        const { citySettings } = useCanvasStore.getState()
        expect(citySettings.undergroundVisible).toBe(true)
        expect(citySettings.externalPipesVisible).toBe(false)
      })
    })

    describe('externalPipesVisible (Story 11-10)', () => {
      it('toggleExternalPipes toggles from false to true', () => {
        useCanvasStore.getState().toggleExternalPipes()
        expect(useCanvasStore.getState().citySettings.externalPipesVisible).toBe(true)
      })

      it('does not affect undergroundVisible', () => {
        useCanvasStore.getState().toggleExternalPipes()
        expect(useCanvasStore.getState().citySettings.undergroundVisible).toBe(false)
      })
    })
  })

  // Radial overlay tests
  describe('showRadialOverlay', () => {
    it('toggleRadialOverlay toggles from false to true', () => {
      useCanvasStore.getState().toggleRadialOverlay()
      expect(useCanvasStore.getState().showRadialOverlay).toBe(true)
    })
  })
})

// nearestNodeId — basic3d layout
describe('nearestNodeId', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
  })

  it('nearestNodeId does not select anything', () => {
    useCanvasStore.getState().setNearestNodeId('node-nearest')
    expect(useCanvasStore.getState().selectedNodeId).toBeNull()
  })
})

describe('canvas store — ParseResult', () => {
  beforeEach(() => {
    useCanvasStore.setState(initialState)
  })

  it('setParseResult stores result and creates resolver', () => {
    const mockResult: ParseResult = {
      graph: {
        nodes: [],
        edges: [],
        metadata: {} as unknown as ParseResult['graph']['metadata'],
        bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } },
      },
      hierarchy: {
        root: { id: 'r', label: 'r', tier: 0, nodeIds: [], children: [] },
        tierCount: {} as unknown as ParseResult['hierarchy']['tierCount'],
        edgesByTier: {} as unknown as ParseResult['hierarchy']['edgesByTier'],
      },
      tiers: {} as unknown as ParseResult['tiers'],
    }
    act(() => useCanvasStore.getState().setParseResult(mockResult))
    const { parseResult, resolver } = useCanvasStore.getState()
    expect(parseResult).toBe(mockResult)
    expect(resolver).not.toBeNull()
  })

  it('goes back to the initial state on reset, whatever was changed', () => {
    const store = useCanvasStore.getState()
    const settings = () => {
      const { citySettings, ...rest } = useCanvasStore.getState()
      return JSON.parse(JSON.stringify({ citySettings, ...rest })) as Record<string, unknown>
    }
    const before = settings()
    store.setCameraPosition({ x: 9, y: 9, z: 9 })
    store.setCameraTarget({ x: 8, y: 8, z: 8 })
    store.selectNode('a')
    store.setHoveredNode('b')
    store.setHighlightedNode('c')
    store.setNearestNodeId('d')
    store.setFlightState(true, 'e')
    store.setLodLevel(4)
    store.setHeightEncoding('loc')
    store.setLayoutDensity(2.5)
    store.toggleLayer('aboveGround')
    store.toggleTransitMapMode()
    store.toggleUndergroundVisible()
    store.toggleExternalPipes()
    store.toggleRadialOverlay()
    store.setActiveSkin('gardener')
    const changed = settings()
    for (const key of ['camera', 'citySettings', 'visibleLayers', 'layoutDensity', 'activeSkin']) {
      expect(changed[key], key).not.toEqual(before[key])
    }
    store.reset()
    expect(settings()).toEqual(before)
  })

  it.each([
    ['toggleTransitMapMode', 'transitMapMode'],
    ['toggleUndergroundVisible', 'undergroundVisible'],
    ['toggleExternalPipes', 'externalPipesVisible'],
  ] as const)('%s switches on and off again', (toggle, setting) => {
    const read = () => useCanvasStore.getState().citySettings[setting]
    expect(read()).toBe(false)
    useCanvasStore.getState()[toggle]()
    expect(read()).toBe(true)
    useCanvasStore.getState()[toggle]()
    expect(read()).toBe(false)
  })

  it('toggleRadialOverlay switches on and off again', () => {
    const { toggleRadialOverlay } = useCanvasStore.getState()
    toggleRadialOverlay()
    expect(useCanvasStore.getState().showRadialOverlay).toBe(true)
    toggleRadialOverlay()
    expect(useCanvasStore.getState().showRadialOverlay).toBe(false)
  })
})
