// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useCanvasStore } from '../../store'
import { drawnCalls, symbolGraph, toCallParseResult } from '../../skins/callHighlightFixtures'
import { useOverheadEdges } from './useOverheadEdges'
import type { IVMEdge } from '../../../../shared/types'

const store = () => useCanvasStore.getState()
const [trioSingle, trioRemote, singleRemote] = drawnCalls as [IVMEdge, IVMEdge, IVMEdge]

function highlightsAfterSelecting(id: string | null, lod: number) {
  act(() => {
    store().setLodLevel(lod)
    store().selectNode(id)
  })
  const { result } = renderHook(() => useOverheadEdges(symbolGraph))
  return {
    result,
    states: Object.fromEntries(
      drawnCalls.map((edge) => [edge.id, result.current.highlightOf(edge)])
    ),
  }
}

describe('useOverheadEdges highlightOf', () => {
  beforeEach(() => {
    store().reset()
    act(() => {
      store().setParseResult(toCallParseResult())
      store().setCameraPosition({ x: 0, y: 0, z: 0 })
    })
  })
  afterEach(() => {
    store().clearWorkspaceData()
    store().reset()
  })

  it('highlights the pair of the class of a selected method and dims the other drawn edges', () => {
    const { states } = highlightsAfterSelecting('Trio.open', 2)
    expect(states[trioSingle.id]).toBe('highlighted')
    expect(states[trioRemote.id]).toBe('dimmed')
    expect(states[singleRemote.id]).toBe('dimmed')
  })

  it('highlights the calls of all methods of a selected class', () => {
    const { states } = highlightsAfterSelecting('Trio', 2)
    expect(states[trioSingle.id]).toBe('highlighted')
    expect(states[trioRemote.id]).toBe('highlighted')
    expect(states[singleRemote.id]).toBe('dimmed')
  })

  it.each([null, 'Trio.guarded', 'Empty'])(
    'is the default for every edge when %s is selected',
    (id) => {
      const { states } = highlightsAfterSelecting(id, 2)
      expect(new Set(Object.values(states))).toEqual(new Set(['default']))
    }
  )

  it('goes back to default when the selection is cleared', () => {
    const { result } = highlightsAfterSelecting('Trio.open', 2)
    expect(result.current.highlightOf(trioRemote)).toBe('dimmed')
    act(() => store().selectNode(null))
    expect(result.current.highlightOf(trioRemote)).toBe('default')
  })

  it('works at LOD 4, where the view is made around the selected method', () => {
    const { states } = highlightsAfterSelecting('Trio.open', 4)
    expect(states[trioSingle.id]).toBe('highlighted')
    expect(states[trioRemote.id]).toBe('dimmed')
  })

  it('matches a raw edge by its id when the view keeps raw calls', () => {
    highlightsAfterSelecting('Trio.open', 4)
    const { result } = renderHook(() => useOverheadEdges(symbolGraph))
    const raw: IVMEdge = { ...trioSingle, id: 'Trio.open--calls--Single.only', source: 'x' }
    expect(result.current.highlightOf(raw)).toBe('highlighted')
  })

  it('keeps the function while the graph and the selection stay', () => {
    const { result } = highlightsAfterSelecting('Trio.open', 2)
    const first = result.current.highlightOf
    act(() => store().setCameraPosition({ x: 5, y: 40, z: 5 }))
    expect(result.current.highlightOf).toBe(first)
  })
})
