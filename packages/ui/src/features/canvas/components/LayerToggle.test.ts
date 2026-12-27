/**
 * LayerToggle Tests
 *
 * Tests the store integration for layer visibility toggling.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { useCanvasStore } from '../store'

describe('LayerToggle store integration', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
  })

  it('shows the above-ground layer by default', () => {
    const { visibleLayers } = useCanvasStore.getState()
    expect(visibleLayers.aboveGround).toBe(true)
  })

  it('toggleLayer("aboveGround") toggles above-ground visibility', () => {
    useCanvasStore.getState().toggleLayer('aboveGround')
    expect(useCanvasStore.getState().visibleLayers.aboveGround).toBe(false)

    useCanvasStore.getState().toggleLayer('aboveGround')
    expect(useCanvasStore.getState().visibleLayers.aboveGround).toBe(true)
  })

  it('resets visibleLayers to defaults on reset()', () => {
    useCanvasStore.getState().toggleLayer('aboveGround')
    useCanvasStore.getState().reset()

    const { visibleLayers } = useCanvasStore.getState()
    expect(visibleLayers.aboveGround).toBe(true)
  })
})
