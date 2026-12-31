// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useCanvasStore } from '../../store'
import { useEdgeFilterStore } from '../../edgeFilterStore'
import { createGraph } from '../../skins/conformanceFixtures'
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
    useEdgeFilterStore.getState().resetFilter()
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

describe('useOverheadEdges with calls switched off', () => {
  /** An import beside the calls, into the class that gets selected */
  const incoming: IVMEdge = {
    ...singleRemote,
    id: 'Single--imports-->Trio',
    source: 'Single',
    target: 'Trio',
    type: 'imports',
  }
  const graph = createGraph(symbolGraph.nodes, [...drawnCalls, incoming])

  beforeEach(() => {
    store().reset()
    useEdgeFilterStore.getState().resetFilter()
    act(() => {
      store().setParseResult(toCallParseResult())
      store().setLodLevel(2)
      store().selectNode('Trio')
    })
  })
  afterEach(() => {
    useEdgeFilterStore.getState().resetFilter()
    store().clearWorkspaceData()
    store().reset()
  })

  const toggleCalls = () => act(() => useEdgeFilterStore.getState().toggleKind('calls'))

  it('draws no call of the selected class, and draws them again when switched on', () => {
    const { result } = renderHook(() => useOverheadEdges(symbolGraph))
    const before = result.current.edges
    expect(before).not.toHaveLength(0)
    toggleCalls()
    expect(result.current.edges).toHaveLength(0)
    toggleCalls()
    expect(result.current.edges).toEqual(before)
  })

  it('does not dim the other edges when no drawn edge is highlighted', () => {
    const { result } = renderHook(() => useOverheadEdges(graph))
    expect(result.current.highlightOf(incoming)).toBe('dimmed')
    toggleCalls()
    expect(result.current.edges).toEqual([incoming])
    expect(result.current.highlightOf(incoming)).toBe('default')
  })

  it('leaves the layout and the camera as they are', () => {
    renderHook(() => useOverheadEdges(graph))
    const { layoutPositions, camera } = store()
    toggleCalls()
    expect(store().layoutPositions).toBe(layoutPositions)
    expect(store().camera).toBe(camera)
  })
})
