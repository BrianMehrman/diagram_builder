// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { SemanticTier } from '@diagram-builder/core'
import { useCanvasStore } from '../store'
import { interiorGraph, symbolTier, toRealisticParseResult } from '../interior/interiorFixtures'
import { createGraph } from '../skins/conformanceFixtures'
import { useFocusedConnections } from './useFocusedConnections'
import type { IVMEdge } from '../../../shared/types'

const link: IVMEdge = {
  id: 'Trio--calls--Single',
  source: 'Trio',
  target: 'Single',
  type: 'calls',
  lod: SemanticTier.Symbol,
  metadata: {},
}
const full = createGraph(interiorGraph.nodes, [link])
const city = symbolTier(full)

describe('useFocusedConnections with a selected method', () => {
  afterEach(() => useCanvasStore.getState().reset())

  const select = (id: string) =>
    act(() => {
      useCanvasStore.getState().setParseResult(toRealisticParseResult(full))
      useCanvasStore.getState().selectNode(id)
    })

  it('has the connections of the class in the city, which has no methods', () => {
    select('Trio.open')
    const { result } = renderHook(() => useFocusedConnections(city))
    expect(result.current.focusNodeId).toBe('Trio')
    expect([...result.current.directNodeIds]).toEqual(['Single'])
  })

  it('keeps the method as the focus in a graph that holds it', () => {
    select('Trio.open')
    const { result } = renderHook(() => useFocusedConnections(full))
    expect(result.current.focusNodeId).toBe('Trio.open')
  })

  it('has no focus without a selection', () => {
    const { result } = renderHook(() => useFocusedConnections(city))
    expect(result.current.focusNodeId).toBeNull()
  })
})
