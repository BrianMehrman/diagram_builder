/**
 * View Mode State Tests
 *
 * The view mode is read from the camera. Nothing but the derived reading writes it, and it
 * cannot be chosen or navigated: the camera is what moves.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useCanvasStore } from './store'
import { buildEnvelopeIndex } from './hooks/structureEnvelopes'

describe('view mode state', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
  })

  it('starts over the city', () => {
    expect(useCanvasStore.getState().viewMode).toBe('city')
    expect(useCanvasStore.getState().envelopes.byId.size).toBe(0)
  })

  it('takes the derived reading', () => {
    useCanvasStore.getState().setDerivedViewMode('cell')
    expect(useCanvasStore.getState().viewMode).toBe('cell')
  })

  it('does not tell anybody when the reading did not change', () => {
    useCanvasStore.getState().setDerivedViewMode('building')
    const listener = vi.fn()
    const unsubscribe = useCanvasStore.subscribe(listener)
    useCanvasStore.getState().setDerivedViewMode('building')
    unsubscribe()
    expect(listener).not.toHaveBeenCalled()
  })

  it('has no way left to switch scenes', () => {
    const state: Record<string, unknown> = useCanvasStore.getState()
    for (const gone of [
      'setViewMode',
      'enterNode',
      'exitToParent',
      'resetToCity',
      'focusHistory',
    ]) {
      expect(state[gone]).toBeUndefined()
    }
  })

  it('goes back to the city on a full reset', () => {
    useCanvasStore.getState().setDerivedViewMode('cell')
    useCanvasStore
      .getState()
      .setEnvelopes(
        buildEnvelopeIndex([{ id: 'a', min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 1, z: 1 } }])
      )
    useCanvasStore.getState().reset()
    expect(useCanvasStore.getState().viewMode).toBe('city')
    expect(useCanvasStore.getState().envelopes.byId.size).toBe(0)
  })
})
