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

  it('sets camera position', () => {
    const newPosition = { x: 10, y: 10, z: 10 }

    useCanvasStore.getState().setCameraPosition(newPosition)

    expect(useCanvasStore.getState().camera.position).toEqual(newPosition)
  })

  it('sets camera target', () => {
    const newTarget = { x: 5, y: 5, z: 5 }

    useCanvasStore.getState().setCameraTarget(newTarget)

    expect(useCanvasStore.getState().camera.target).toEqual(newTarget)
  })

  it('sets zoom level', () => {
    useCanvasStore.getState().setZoom(2)

    expect(useCanvasStore.getState().camera.zoom).toBe(2)
  })

  it('sets camera state partially', () => {
    useCanvasStore.getState().setCamera({ zoom: 1.5 })

    const { camera } = useCanvasStore.getState()
    expect(camera.zoom).toBe(1.5)
    expect(camera.position).toEqual({ x: 0, y: 5, z: 10 }) // Unchanged
  })

  it('selects a node', () => {
    useCanvasStore.getState().selectNode('node-123')

    expect(useCanvasStore.getState().selectedNodeId).toBe('node-123')
  })

  it('deselects a node', () => {
    useCanvasStore.getState().selectNode('node-123')
    useCanvasStore.getState().selectNode(null)

    expect(useCanvasStore.getState().selectedNodeId).toBeNull()
  })

  it('sets hovered node', () => {
    useCanvasStore.getState().setHoveredNode('node-456')

    expect(useCanvasStore.getState().hoveredNodeId).toBe('node-456')
  })

  it('sets LOD level', () => {
    useCanvasStore.getState().setLodLevel(3)

    expect(useCanvasStore.getState().lodLevel).toBe(3)
  })

  it('resets to default state', () => {
    // Modify state
    useCanvasStore.getState().setCameraPosition({ x: 100, y: 100, z: 100 })
    useCanvasStore.getState().selectNode('node-123')
    useCanvasStore.getState().setLodLevel(5)

    // Reset
    useCanvasStore.getState().reset()

    const state = useCanvasStore.getState()
    expect(state.camera.position).toEqual({ x: 0, y: 5, z: 10 })
    expect(state.selectedNodeId).toBeNull()
    expect(state.lodLevel).toBe(1)
  })

  // Highlighted node state tests
  describe('highlighted node state', () => {
    it('has null highlighted node by default', () => {
      expect(useCanvasStore.getState().highlightedNodeId).toBeNull()
    })

    it('sets highlighted node', () => {
      useCanvasStore.getState().setHighlightedNode('node-789')
      expect(useCanvasStore.getState().highlightedNodeId).toBe('node-789')
    })

    it('clears highlighted node', () => {
      useCanvasStore.getState().setHighlightedNode('node-789')
      useCanvasStore.getState().setHighlightedNode(null)
      expect(useCanvasStore.getState().highlightedNodeId).toBeNull()
    })

    it('resets highlighted node on reset', () => {
      useCanvasStore.getState().setHighlightedNode('node-789')
      useCanvasStore.getState().reset()
      expect(useCanvasStore.getState().highlightedNodeId).toBeNull()
    })
  })

  // Flight state tests
  describe('flight state', () => {
    it('has false isFlying by default', () => {
      expect(useCanvasStore.getState().isFlying).toBe(false)
    })

    it('has null flightTargetNodeId by default', () => {
      expect(useCanvasStore.getState().flightTargetNodeId).toBeNull()
    })

    it('sets flight state', () => {
      useCanvasStore.getState().setFlightState(true, 'target-node')
      expect(useCanvasStore.getState().isFlying).toBe(true)
      expect(useCanvasStore.getState().flightTargetNodeId).toBe('target-node')
    })

    it('clears flight state', () => {
      useCanvasStore.getState().setFlightState(true, 'target-node')
      useCanvasStore.getState().setFlightState(false, null)
      expect(useCanvasStore.getState().isFlying).toBe(false)
      expect(useCanvasStore.getState().flightTargetNodeId).toBeNull()
    })

    it('resets flight state on reset', () => {
      useCanvasStore.getState().setFlightState(true, 'target-node')
      useCanvasStore.getState().reset()
      expect(useCanvasStore.getState().isFlying).toBe(false)
      expect(useCanvasStore.getState().flightTargetNodeId).toBeNull()
    })
  })

  // City settings tests
  describe('citySettings', () => {
    describe('default values', () => {
      it('has default heightEncoding of methodCount', () => {
        expect(useCanvasStore.getState().citySettings.heightEncoding).toBe('methodCount')
      })

      it('has default transitMapMode of false', () => {
        expect(useCanvasStore.getState().citySettings.transitMapMode).toBe(false)
      })

      it('has all atmosphereOverlays defaulting to false', () => {
        const { atmosphereOverlays } = useCanvasStore.getState().citySettings
        expect(atmosphereOverlays.cranes).toBe(false)
        expect(atmosphereOverlays.smog).toBe(false)
        expect(atmosphereOverlays.lighting).toBe(false)
        expect(atmosphereOverlays.deprecated).toBe(false)
      })

      it('has all edgeTierVisibility defaulting to true', () => {
        const { edgeTierVisibility } = useCanvasStore.getState().citySettings
        expect(edgeTierVisibility.crossDistrict).toBe(true)
        expect(edgeTierVisibility.inheritance).toBe(true)
      })

      it('has default cityVersion of v2', () => {
        expect(useCanvasStore.getState().citySettings.cityVersion).toBe('v2')
      })
    })

    describe('setCityVersion', () => {
      it('sets city version to v2', () => {
        useCanvasStore.getState().setCityVersion('v2')
        expect(useCanvasStore.getState().citySettings.cityVersion).toBe('v2')
      })

      it('sets city version back to v1', () => {
        useCanvasStore.getState().setCityVersion('v2')
        useCanvasStore.getState().setCityVersion('v1')
        expect(useCanvasStore.getState().citySettings.cityVersion).toBe('v1')
      })
    })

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

      it('toggles transitMapMode back to false', () => {
        useCanvasStore.getState().toggleTransitMapMode()
        useCanvasStore.getState().toggleTransitMapMode()
        expect(useCanvasStore.getState().citySettings.transitMapMode).toBe(false)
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

      it('toggles an overlay off after toggling on', () => {
        useCanvasStore.getState().toggleAtmosphereOverlay('cranes')
        useCanvasStore.getState().toggleAtmosphereOverlay('cranes')
        expect(useCanvasStore.getState().citySettings.atmosphereOverlays.cranes).toBe(false)
      })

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

      it('toggles back on after toggling off', () => {
        useCanvasStore.getState().toggleEdgeTierVisibility('crossDistrict')
        useCanvasStore.getState().toggleEdgeTierVisibility('crossDistrict')
        expect(useCanvasStore.getState().citySettings.edgeTierVisibility.crossDistrict).toBe(true)
      })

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
        useCanvasStore.getState().setCityVersion('v2')
        useCanvasStore.getState().setHeightEncoding('complexity')
        useCanvasStore.getState().toggleTransitMapMode()
        useCanvasStore.getState().toggleAtmosphereOverlay('cranes')
        useCanvasStore.getState().toggleAtmosphereOverlay('smog')
        useCanvasStore.getState().toggleEdgeTierVisibility('crossDistrict')

        useCanvasStore.getState().reset()

        const { citySettings } = useCanvasStore.getState()
        expect(citySettings.cityVersion).toBe('v2')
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
      it('defaults to false', () => {
        expect(useCanvasStore.getState().citySettings.undergroundVisible).toBe(false)
      })

      it('toggleUndergroundVisible toggles from false to true', () => {
        useCanvasStore.getState().toggleUndergroundVisible()
        expect(useCanvasStore.getState().citySettings.undergroundVisible).toBe(true)
      })

      it('toggleUndergroundVisible toggles back to false', () => {
        useCanvasStore.getState().toggleUndergroundVisible()
        useCanvasStore.getState().toggleUndergroundVisible()
        expect(useCanvasStore.getState().citySettings.undergroundVisible).toBe(false)
      })

      it('does not affect other citySettings fields', () => {
        useCanvasStore.getState().setCityVersion('v2')
        useCanvasStore.getState().toggleUndergroundVisible()
        const { citySettings } = useCanvasStore.getState()
        expect(citySettings.undergroundVisible).toBe(true)
        expect(citySettings.cityVersion).toBe('v2')
        expect(citySettings.externalPipesVisible).toBe(false)
      })

      it('resets to false on reset()', () => {
        useCanvasStore.getState().toggleUndergroundVisible()
        useCanvasStore.getState().reset()
        expect(useCanvasStore.getState().citySettings.undergroundVisible).toBe(false)
      })
    })

    describe('externalPipesVisible (Story 11-10)', () => {
      it('defaults to false', () => {
        expect(useCanvasStore.getState().citySettings.externalPipesVisible).toBe(false)
      })

      it('toggleExternalPipes toggles from false to true', () => {
        useCanvasStore.getState().toggleExternalPipes()
        expect(useCanvasStore.getState().citySettings.externalPipesVisible).toBe(true)
      })

      it('toggleExternalPipes toggles back to false', () => {
        useCanvasStore.getState().toggleExternalPipes()
        useCanvasStore.getState().toggleExternalPipes()
        expect(useCanvasStore.getState().citySettings.externalPipesVisible).toBe(false)
      })

      it('does not affect undergroundVisible', () => {
        useCanvasStore.getState().toggleExternalPipes()
        expect(useCanvasStore.getState().citySettings.undergroundVisible).toBe(false)
      })

      it('resets to false on reset()', () => {
        useCanvasStore.getState().toggleExternalPipes()
        useCanvasStore.getState().reset()
        expect(useCanvasStore.getState().citySettings.externalPipesVisible).toBe(false)
      })
    })
  })

  // Radial overlay tests
  describe('showRadialOverlay', () => {
    it('defaults showRadialOverlay to false', () => {
      expect(useCanvasStore.getState().showRadialOverlay).toBe(false)
    })

    it('toggleRadialOverlay toggles from false to true', () => {
      useCanvasStore.getState().toggleRadialOverlay()
      expect(useCanvasStore.getState().showRadialOverlay).toBe(true)
    })

    it('toggleRadialOverlay toggles back to false', () => {
      useCanvasStore.getState().toggleRadialOverlay()
      useCanvasStore.getState().toggleRadialOverlay()
      expect(useCanvasStore.getState().showRadialOverlay).toBe(false)
    })

    it('reset clears showRadialOverlay', () => {
      useCanvasStore.getState().toggleRadialOverlay()
      useCanvasStore.getState().reset()
      expect(useCanvasStore.getState().showRadialOverlay).toBe(false)
    })
  })
})

// nearestNodeId — basic3d layout
describe('nearestNodeId', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
  })

  it('initialises nearestNodeId as null', () => {
    expect(useCanvasStore.getState().nearestNodeId).toBeNull()
  })

  it('setNearestNodeId sets a node id', () => {
    useCanvasStore.getState().setNearestNodeId('node-abc')
    expect(useCanvasStore.getState().nearestNodeId).toBe('node-abc')
  })

  it('setNearestNodeId accepts null to clear', () => {
    useCanvasStore.getState().setNearestNodeId('node-abc')
    useCanvasStore.getState().setNearestNodeId(null)
    expect(useCanvasStore.getState().nearestNodeId).toBeNull()
  })

  it('should reset nearestNodeId to null on reset', () => {
    const store = useCanvasStore.getState()
    expect(store.nearestNodeId).toBeNull()
    store.setNearestNodeId('node-before-reset')
    expect(useCanvasStore.getState().nearestNodeId).toBe('node-before-reset')
    useCanvasStore.getState().reset()
    expect(useCanvasStore.getState().nearestNodeId).toBeNull()
  })

  it('nearestNodeId is independent of focusedNodeId', () => {
    useCanvasStore.getState().setNearestNodeId('node-nearest')
    expect(useCanvasStore.getState().focusedNodeId).toBeNull()
  })
})

describe('canvas store — ParseResult', () => {
  beforeEach(() => {
    useCanvasStore.setState(initialState)
  })

  it('initialises parseResult and resolver as null', () => {
    const { parseResult, resolver } = useCanvasStore.getState()
    expect(parseResult).toBeNull()
    expect(resolver).toBeNull()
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

  it('initialises activeLayout as city', () => {
    expect(useCanvasStore.getState().activeLayout).toBe('city')
  })

  it('setActiveLayout updates activeLayout', () => {
    act(() => useCanvasStore.getState().setActiveLayout('basic3d'))
    expect(useCanvasStore.getState().activeLayout).toBe('basic3d')
  })
})

describe('store — layout async state', () => {
  beforeEach(() => useCanvasStore.getState().reset())

  it('layoutState defaults to idle', () => {
    expect(useCanvasStore.getState().layoutState).toBe('idle')
  })

  it('setLayoutState updates layoutState', () => {
    useCanvasStore.getState().setLayoutState('computing')
    expect(useCanvasStore.getState().layoutState).toBe('computing')
  })

  it('layoutProgress defaults to 0', () => {
    expect(useCanvasStore.getState().layoutProgress).toBe(0)
  })

  it('setLayoutProgress updates layoutProgress', () => {
    useCanvasStore.getState().setLayoutProgress(0.5)
    expect(useCanvasStore.getState().layoutProgress).toBe(0.5)
  })

  it('clusters defaults to empty Map', () => {
    expect(useCanvasStore.getState().clusters.size).toBe(0)
  })

  it('setClusters replaces clusters', () => {
    const c = new Map([
      [
        'cluster:auth',
        {
          id: 'cluster:auth',
          label: 'auth (3)',
          nodeIds: ['a', 'b', 'c'],
          centroid: { x: 0, y: 0, z: 0 },
          radius: 10,
          dominantType: 'file',
        },
      ],
    ])
    useCanvasStore.getState().setClusters(c)
    expect(useCanvasStore.getState().clusters.size).toBe(1)
  })

  it('reset clears layoutState to idle and layoutProgress to 0', () => {
    useCanvasStore.getState().setLayoutState('computing')
    useCanvasStore.getState().setLayoutProgress(0.7)
    useCanvasStore.getState().reset()
    expect(useCanvasStore.getState().layoutState).toBe('idle')
    expect(useCanvasStore.getState().layoutProgress).toBe(0)
    expect(useCanvasStore.getState().clusters.size).toBe(0)
  })
})

describe('activeSkin', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
  })

  it('defaults to architect', () => {
    expect(useCanvasStore.getState().activeSkin).toBe('architect')
  })

  it('setActiveSkin switches the skin', () => {
    useCanvasStore.getState().setActiveSkin('gardener')
    expect(useCanvasStore.getState().activeSkin).toBe('gardener')
  })

  it('reset restores architect', () => {
    useCanvasStore.getState().setActiveSkin('gardener')
    useCanvasStore.getState().reset()
    expect(useCanvasStore.getState().activeSkin).toBe('architect')
  })
})
