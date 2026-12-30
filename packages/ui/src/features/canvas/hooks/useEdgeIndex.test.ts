// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useCanvasStore } from '../store'
import { conformanceGraph, EDGES, toParseResult } from '../skins/conformanceFixtures'
import { getNodeEdges } from '../edgeIndex'
import { useEdgeIndex } from './useEdgeIndex'

beforeEach(() => {
  useCanvasStore.getState().reset()
})

describe('useEdgeIndex', () => {
  it('is null without a graph', () => {
    const { result } = renderHook(() => useEdgeIndex())
    expect(result.current).toBeNull()
  })

  it('knows the edges of the graph after setParseResult', () => {
    const { result } = renderHook(() => useEdgeIndex())
    act(() => useCanvasStore.getState().setParseResult(toParseResult(conformanceGraph)))
    expect(result.current).not.toBeNull()
    const edges = getNodeEdges(result.current!, EDGES.call.source, 'calls')
    expect(edges.outgoing.map((e) => e.id)).toContain(EDGES.call.id)
  })

  it('returns the same object across re-renders and unrelated store changes', () => {
    act(() => useCanvasStore.getState().setParseResult(toParseResult(conformanceGraph)))
    const { result, rerender } = renderHook(() => useEdgeIndex())
    const first = result.current
    rerender()
    expect(result.current).toBe(first)
    act(() => useCanvasStore.getState().selectNode('functionA'))
    act(() => useCanvasStore.getState().setZoom(3))
    expect(result.current).toBe(first)
  })

  it('goes back to null when the workspace is cleared', () => {
    act(() => useCanvasStore.getState().setParseResult(toParseResult(conformanceGraph)))
    const { result } = renderHook(() => useEdgeIndex())
    expect(result.current).not.toBeNull()
    act(() => useCanvasStore.getState().clearWorkspaceData())
    expect(result.current).toBeNull()
  })
})
