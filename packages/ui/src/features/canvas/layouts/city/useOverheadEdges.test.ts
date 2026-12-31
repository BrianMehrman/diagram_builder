// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useCanvasStore } from '../../store'
import { useEdgeFilterStore } from '../../edgeFilterStore'
import { createGraph } from '../../skins/conformanceFixtures'
import { crossFolderCalls } from '../../skins/farCallFixtures'
import { interiorNodes, toRealisticParseResult } from '../../interior/interiorFixtures'
import {
  drawnCalls,
  rawCalls,
  symbolGraph,
  toCallParseResult,
} from '../../skins/callHighlightFixtures'
import { useOverheadEdges } from './useOverheadEdges'
import { SemanticTier } from '@diagram-builder/core'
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

describe('useOverheadEdges with an edge filter', () => {
  const filters = () => useEdgeFilterStore.getState()
  const clear = () =>
    act(() => {
      store().clearWorkspaceData()
      store().reset()
      filters().resetFilter()
      filters().chooseConnection(null)
    })
  beforeEach(() => {
    clear()
    store().setParseResult(toCallParseResult())
    store().setLodLevel(2)
  })
  afterEach(clear)

  const draw = (graph = symbolGraph) => renderHook(() => useOverheadEdges(graph)).result
  const select = (id: string) => act(() => store().selectNode(id))
  const choose = (edgeId: string, source: string, target: string) =>
    act(() => {
      store().selectNode(source)
      filters().chooseConnection({ edgeId, source, target })
    })
  /** How each drawn edge looks, by its id */
  const looks = ({ current }: ReturnType<typeof draw>) =>
    Object.fromEntries(current.edges.map((edge) => [edge.id, current.highlightOf(edge)]))

  /** An import beside the calls, into Trio */
  const incoming: IVMEdge = {
    ...singleRemote,
    id: 'Single--imports-->Trio',
    source: 'Single',
    target: 'Trio',
    type: 'imports',
  }
  const withImport = createGraph(symbolGraph.nodes, [...drawnCalls, incoming])

  it('does not dim the other edges when the filter hides every highlighted one', () => {
    const drawn = draw(withImport)
    select('Trio')
    expect(looks(drawn)[incoming.id]).toBe('dimmed')
    act(() => filters().toggleKind('calls'))
    expect(looks(drawn)).toEqual({ [incoming.id]: 'default' })
  })

  it('reads the direction from the class of the selected method', () => {
    const drawn = draw()
    select('Single.only')
    act(() => filters().setDirection('out'))
    expect(Object.keys(looks(drawn))).toEqual([singleRemote.id])
    act(() => filters().setDirection('in'))
    expect(Object.keys(looks(drawn))).toEqual([trioSingle.id])
  })

  it('draws no pair that has only uncertain calls', () => {
    // The only call from Trio to Single was matched by name
    const calls = rawCalls.map((call) =>
      call.source === 'Trio.open'
        ? { ...call, metadata: { properties: { uncertain: true } } }
        : call
    )
    store().setParseResult({ ...toCallParseResult(), graph: createGraph(interiorNodes, calls) })
    const drawn = draw()
    select('Trio')
    expect(Object.keys(looks(drawn))).toEqual([trioSingle.id, trioRemote.id])
    act(() => filters().toggleHideUncertain())
    expect(Object.keys(looks(drawn))).toEqual([trioRemote.id])
  })

  it('highlights only the chosen one of the calls of a class', () => {
    const drawn = draw()
    choose('Trio.hidden--calls--Remote.faraway', 'Trio', 'Remote')
    expect(looks(drawn)).toEqual({ [trioSingle.id]: 'dimmed', [trioRemote.id]: 'highlighted' })
  })

  it('draws the chosen connection also when the filter hides it', () => {
    const drawn = draw()
    act(() => filters().setPath('no/such/folder'))
    choose('Trio.open--calls--Single.only', 'Trio.open', 'Single.only')
    expect(looks(drawn)).toEqual({ [trioSingle.id]: 'highlighted' })
  })

  it('highlights a chosen import', () => {
    const drawn = draw(withImport)
    choose(incoming.id, 'Single', 'Trio')
    expect(looks(drawn)).toMatchObject({
      [incoming.id]: 'highlighted',
      [singleRemote.id]: 'dimmed',
    })
  })

  it('dims nothing because of a connection inside one class, which has no line', () => {
    const drawn = draw()
    select('Trio.open')
    const before = looks(drawn)
    choose('inside', 'Trio.open', 'Trio.hidden')
    expect(looks(drawn)).toEqual(before)
  })

  describe('with nothing selected and the camera far away', () => {
    function drawFar(count: number, path: string, lod = 2, inside = 0) {
      const parsed = toRealisticParseResult(crossFolderCalls(count, inside))
      act(() => {
        store().setParseResult(parsed)
        store().setLodLevel(lod)
        store().setCameraPosition({ x: 5000, y: 5000, z: 5000 })
        filters().setPath(path)
      })
      return draw(parsed.tiers[SemanticTier.Symbol])
    }

    it.each([
      ['all of 100 calls', 100, 'src/a', 2, 100],
      ['none of 101 calls', 101, 'src/a', 2, 0],
      ['none without a path', 100, '', 2, 0],
      ['none at LOD 1', 100, 'src/a', 1, 0],
    ])('draws %s', (_, count, path, lod, drawn) => {
      expect(drawFar(count, path, lod).current.edges).toHaveLength(drawn)
    })

    it('counts only the calls between folders against the limit', () => {
      expect(drawFar(11, 'src/a', 2, 110).current.edges).toHaveLength(11)
    })

    it('keeps the list while the camera moves, so that no line is drawn again', () => {
      const drawn = drawFar(100, 'src/a')
      const before = drawn.current.edges
      act(() => store().setCameraPosition({ x: 900, y: 30, z: -40 }))
      expect(drawn.current.edges).toBe(before)
    })
  })
})
