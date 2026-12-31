// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useCanvasStore } from '../../store'
import { useEdgeFilterStore, type ChosenConnection } from '../../edgeFilterStore'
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
import { useEdgeFilter } from '../../hooks/useEdgeFilter'
import type { EdgeDirection } from '../../edgeFilter'
import { SemanticTier } from '@diagram-builder/core'
import type { IVMEdge, IVMNode } from '../../../../shared/types'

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

describe('useOverheadEdges with a chosen connection', () => {
  const choose = (chosen: ChosenConnection) =>
    act(() => {
      store().selectNode(chosen.source)
      useEdgeFilterStore.getState().chooseConnection(chosen)
    })

  /** How each drawn edge looks, by its id */
  const drawn = ({ edges, highlightOf }: ReturnType<typeof useOverheadEdges>) =>
    Object.fromEntries(edges.map((edge) => [edge.id, highlightOf(edge)]))

  const openToOnly = {
    edgeId: 'Trio.open--calls--Single.only',
    source: 'Trio.open',
    target: 'Single.only',
  }

  beforeEach(() => {
    store().reset()
    useEdgeFilterStore.getState().resetFilter()
    useEdgeFilterStore.getState().chooseConnection(null)
    act(() => {
      store().setParseResult(toCallParseResult())
      store().setLodLevel(2)
    })
  })
  afterEach(() => {
    useEdgeFilterStore.getState().resetFilter()
    useEdgeFilterStore.getState().chooseConnection(null)
    store().clearWorkspaceData()
    store().reset()
  })

  it('highlights only the chosen one of the calls of a class', () => {
    const { result } = renderHook(() => useOverheadEdges(symbolGraph))
    choose({ edgeId: 'Trio.hidden--calls--Remote.faraway', source: 'Trio', target: 'Remote' })

    expect(drawn(result.current)).toEqual({
      [trioSingle.id]: 'dimmed',
      [trioRemote.id]: 'highlighted',
    })
  })

  it('draws the chosen call of a method also when calls are switched off', () => {
    const { result } = renderHook(() => useOverheadEdges(symbolGraph))
    act(() => useEdgeFilterStore.getState().toggleKind('calls'))
    choose(openToOnly)

    expect(drawn(result.current)).toEqual({ [trioSingle.id]: 'highlighted' })
  })

  it('draws the chosen call also when the path of the filter hides it', () => {
    const { result } = renderHook(() => useOverheadEdges(symbolGraph))
    act(() => useEdgeFilterStore.getState().setPath('no/such/folder'))
    expect(drawn(result.current)).toEqual({})
    choose(openToOnly)

    expect(drawn(result.current)).toEqual({ [trioSingle.id]: 'highlighted' })
  })

  it('looks as before when another connection is chosen or the choice ends', () => {
    const { result } = renderHook(() => useOverheadEdges(symbolGraph))
    choose(openToOnly)
    act(() => useEdgeFilterStore.getState().chooseConnection(null))
    act(() => store().selectNode('Trio'))

    expect(drawn(result.current)).toEqual({
      [trioSingle.id]: 'highlighted',
      [trioRemote.id]: 'highlighted',
    })
  })

  it('dims nothing because of a connection inside one class, which has no line', () => {
    const { result } = renderHook(() => useOverheadEdges(symbolGraph))
    act(() => store().selectNode('Trio.open'))
    const before = drawn(result.current)
    choose({ edgeId: 'inside', source: 'Trio.open', target: 'Trio.hidden' })

    expect(drawn(result.current)).toEqual(before)
  })

  describe('of another kind', () => {
    const helper: IVMNode = {
      id: 'helper',
      type: 'function',
      lod: SemanticTier.Symbol,
      position: { x: 0, y: 0, z: 0 },
      parentId: 'file',
      metadata: { label: 'helper', path: 'src/area/shapes.ts', properties: {} },
    }
    const edge = (source: string, type: IVMEdge['type'], target: string): IVMEdge => ({
      id: `${source}--${type}-->${target}`,
      source,
      target,
      type,
      lod: SemanticTier.Symbol,
      metadata: {},
    })

    it.each([
      ['a function', 'calls', 'helper', 'Remote', 'calls'],
      ['a file', 'imports', 'file', 'fileRemote', 'imports'],
      ['a class', 'inheritance', 'Single', 'Remote', 'extends'],
    ] as const)('highlights one edge of %s (%s), also when hidden', (_, kind, from, to, type) => {
      const chosen = edge(from, type, to)
      const other = edge(from, 'depends_on', 'Trio')
      const parsed = toRealisticParseResult(
        createGraph([...interiorNodes, helper], [chosen, other])
      )
      act(() => store().setParseResult(parsed))
      const { result } = renderHook(() => useOverheadEdges(parsed.tiers[SemanticTier.Symbol]))
      choose({ edgeId: chosen.id, source: from, target: to })

      expect(drawn(result.current)).toEqual({ [chosen.id]: 'highlighted', [other.id]: 'dimmed' })

      act(() => useEdgeFilterStore.getState().toggleKind(kind))

      expect(drawn(result.current)[chosen.id]).toBe('highlighted')
    })
  })
})

describe('useOverheadEdges from far away', () => {
  beforeEach(() => {
    store().reset()
    useEdgeFilterStore.getState().resetFilter()
    useEdgeFilterStore.getState().chooseConnection(null)
  })
  afterEach(() => {
    useEdgeFilterStore.getState().resetFilter()
    store().clearWorkspaceData()
    store().reset()
  })

  /** The edges drawn with nothing selected and the camera far from everything */
  function drawFar(count: number, path: string, lod: number, inside = 0) {
    const parsed = toRealisticParseResult(crossFolderCalls(count, inside))
    act(() => {
      store().setParseResult(parsed)
      store().setLodLevel(lod)
      store().setCameraPosition({ x: 5000, y: 5000, z: 5000 })
      useEdgeFilterStore.getState().setPath(path)
    })
    return renderHook(() => useOverheadEdges(parsed.tiers[SemanticTier.Symbol])).result
  }

  it.each([2, 3, 4])('draws all calls of a narrow filter at LOD %i', (lod) => {
    expect(drawFar(100, 'src/a', lod).current.edges).toHaveLength(100)
  })

  it.each([
    ['101 calls pass', 101, 'src/a'],
    ['there is no path', 100, ''],
    ['the path is only spaces', 100, '   '],
  ])('draws no call at LOD 2 when %s', (_, count, path) => {
    expect(drawFar(count, path, 2).current.edges).toEqual([])
  })

  it('counts only the calls between folders against the limit', () => {
    expect(drawFar(11, 'src/a', 2, 110).current.edges).toHaveLength(11)
  })

  // a0 has five calls inside its folder and one to the other one: they are drawn once selected
  it.each([
    [100, 105],
    [101, 6],
  ])('is as narrow with %i calls when a node is selected', (count, drawn) => {
    const result = drawFar(count, 'src/a', 2, 5)
    act(() => store().selectNode('a0'))
    expect(result.current.edges).toHaveLength(drawn)
  })

  it('draws no call at LOD 1', () => {
    expect(drawFar(100, 'src/a', 1).current.edges).toEqual([])
  })

  it('keeps the list while the camera moves', () => {
    const result = drawFar(100, 'src/a', 2)
    const before = result.current.edges
    act(() => store().setCameraPosition({ x: 0, y: 0, z: 0 }))
    act(() => store().setCameraPosition({ x: 900, y: 30, z: -40 }))
    expect(result.current.edges).toBe(before)
  })
})

describe('useOverheadEdges with a direction', () => {
  const direct = (direction: EdgeDirection) =>
    act(() => useEdgeFilterStore.getState().setDirection(direction))
  const ids = ({ edges }: ReturnType<typeof useOverheadEdges>) => edges.map((edge) => edge.id)
  const select = (id: string | null) => act(() => store().selectNode(id))

  beforeEach(() => {
    store().reset()
    useEdgeFilterStore.getState().resetFilter()
    useEdgeFilterStore.getState().chooseConnection(null)
    act(() => {
      store().setParseResult(toCallParseResult())
      store().setLodLevel(2)
    })
  })
  afterEach(() => {
    useEdgeFilterStore.getState().resetFilter()
    useEdgeFilterStore.getState().chooseConnection(null)
    store().clearWorkspaceData()
    store().reset()
  })

  it.each(['Single', 'Single.only'])('reads it from the class when %s is selected', (id) => {
    const { result } = renderHook(() => useOverheadEdges(symbolGraph))
    select(id)
    direct('out')
    expect(ids(result.current)).toEqual([singleRemote.id])
    direct('in')
    expect(ids(result.current)).toEqual([trioSingle.id])
    direct('both')
    expect(ids(result.current)).toEqual([trioSingle.id, singleRemote.id])
  })

  it('stays when another node is selected', () => {
    const { result } = renderHook(() => useOverheadEdges(symbolGraph))
    direct('in')
    select('Single')
    select('Remote')

    expect(ids(result.current)).toEqual([trioRemote.id, singleRemote.id])
    select('Trio')
    expect(ids(result.current)).toEqual([])
  })

  it('leaves the edges of other nodes near the camera', () => {
    act(() => {
      store().setLodLevel(4)
      store().setCameraPosition({ x: 0, y: 0, z: 0 })
    })
    const { result } = renderHook(() => useOverheadEdges(symbolGraph))
    const all = ids(result.current)
    direct('out')
    expect(ids(result.current)).toEqual(all)

    select('Single')
    expect(ids(result.current)).toEqual(all.filter((id) => id !== trioSingle.id))
  })

  it('draws the chosen call also against the direction', () => {
    const { result } = renderHook(() => useOverheadEdges(symbolGraph))
    direct('in')
    act(() => {
      store().selectNode('Trio.open')
      useEdgeFilterStore.getState().chooseConnection({
        edgeId: 'Trio.open--calls--Single.only',
        source: 'Trio.open',
        target: 'Single.only',
      })
    })

    expect(ids(result.current)).toEqual([trioSingle.id])
  })

  it('keeps one test for the edges while the selection changes and the direction is both', () => {
    const { result } = renderHook(() => useEdgeFilter(symbolGraph))
    const before = result.current
    select('Single')
    expect(result.current).toBe(before)

    direct('out')
    const directed = result.current
    select('Trio')
    expect(result.current).not.toBe(directed)
  })
})

describe('useOverheadEdges with uncertain calls hidden', () => {
  /** The only call from Trio to Single was matched by name */
  const parsed = () => ({
    ...toCallParseResult(),
    graph: createGraph(
      interiorNodes,
      rawCalls.map((call) =>
        call.source === 'Trio.open'
          ? { ...call, metadata: { properties: { uncertain: true } } }
          : call
      )
    ),
  })
  const toggle = () => act(() => useEdgeFilterStore.getState().toggleHideUncertain())

  beforeEach(() => {
    store().reset()
    useEdgeFilterStore.getState().resetFilter()
    useEdgeFilterStore.getState().chooseConnection(null)
    act(() => {
      store().setParseResult(parsed())
      store().setLodLevel(2)
      store().selectNode('Trio')
    })
  })
  afterEach(() => {
    useEdgeFilterStore.getState().resetFilter()
    useEdgeFilterStore.getState().chooseConnection(null)
    store().clearWorkspaceData()
    store().reset()
  })

  const idsOf = ({ edges }: ReturnType<typeof useOverheadEdges>) => edges.map(({ id }) => id)

  it('draws no pair that has only uncertain calls, and keeps the others', () => {
    const { result } = renderHook(() => useOverheadEdges(symbolGraph))
    expect(idsOf(result.current)).toEqual([trioSingle.id, trioRemote.id])
    toggle()
    expect(idsOf(result.current)).toEqual([trioRemote.id])
  })

  it('draws the chosen connection, also when it is uncertain', () => {
    const { result } = renderHook(() => useOverheadEdges(symbolGraph))
    toggle()
    act(() => {
      store().selectNode('Trio.open')
      useEdgeFilterStore.getState().chooseConnection({
        edgeId: 'Trio.open--calls--Single.only',
        source: 'Trio.open',
        target: 'Single.only',
      })
    })

    expect(idsOf(result.current)).toContain(trioSingle.id)
    expect(result.current.highlightOf(trioSingle)).toBe('highlighted')
  })
})
