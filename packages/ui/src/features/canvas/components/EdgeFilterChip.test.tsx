import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { useCanvasStore } from '../store'
import { useEdgeFilterStore } from '../edgeFilterStore'
import { useEdgeCounts } from '../hooks/useEdgeCounts'
import { conformanceGraph, toParseResult } from '../skins/conformanceFixtures'
import { toCallParseResult } from '../skins/callHighlightFixtures'
import { Navigation } from '../../navigation/Navigation'

const canvas = () => useCanvasStore.getState()
const filters = () => useEdgeFilterStore.getState()
const chip = () => screen.queryByRole('button', { name: 'Clear the connection filter' })

/** The chip where the user sees it: with the search box, which is always on screen */
describe('the connection filter chip', () => {
  beforeEach(() => {
    canvas().reset()
    filters().resetFilter()
    canvas().setParseResult(toParseResult(conformanceGraph))
    render(<Navigation />)
  })

  it('is not there while nothing is filtered', () => {
    expect(chip()).not.toBeInTheDocument()
  })

  it('says how many connections pass, and how many there are', () => {
    act(() => filters().toggleKind('imports'))
    expect(chip()).toHaveTextContent('3 of 5 connections · Clear')
  })

  it('counts with the path and the test files of the filter', () => {
    act(() => filters().setPath('src/beta'))
    expect(chip()).toHaveTextContent('4 of 5 connections')
    act(() => filters().setPath('lodash'))
    expect(chip()).toHaveTextContent('1 of 5 connections')
  })

  it('counts without the pairs that have only uncertain calls', () => {
    const parsed = toCallParseResult()
    const uncertain = parsed.graph.edges.map((call) =>
      call.source === 'Trio.open'
        ? { ...call, metadata: { properties: { uncertain: true } } }
        : call
    )
    act(() => {
      canvas().setParseResult({ ...parsed, graph: { ...parsed.graph, edges: uncertain } })
      filters().toggleHideUncertain()
    })
    expect(chip()).toHaveTextContent('2 of 3 connections')
  })

  it('announces a change of the number', () => {
    const status = screen.getByRole('status')
    act(() => filters().toggleKind('imports'))
    expect(status).toHaveTextContent('3 of 5 connections')
    act(() => filters().toggleKind('calls'))
    expect(status).toHaveTextContent('2 of 5 connections')
  })

  it('clears the filter, and keeps the selection and the camera', () => {
    act(() => {
      canvas().selectNode('ClassA')
      canvas().setCameraPosition({ x: 1, y: 2, z: 3 })
      filters().toggleKind('calls')
    })
    const { camera } = canvas()
    fireEvent.click(chip()!)
    expect(chip()).not.toBeInTheDocument()
    expect(filters().filter.kinds.calls).toBe(true)
    expect(canvas().selectedNodeId).toBe('ClassA')
    expect(canvas().camera).toBe(camera)
  })

  it('is not there in the Basic 3D layout', () => {
    act(() => {
      filters().toggleKind('calls')
      canvas().setActiveLayout('basic3d')
    })
    expect(chip()).not.toBeInTheDocument()
  })

  it('is not there without a graph', () => {
    act(() => {
      canvas().clearWorkspaceData()
      filters().toggleKind('calls')
    })
    expect(chip()).not.toBeInTheDocument()
    expect(screen.queryByText(/connections/)).not.toBeInTheDocument()
  })
})

describe('the connection counts', () => {
  beforeEach(() => {
    canvas().reset()
    filters().resetFilter()
    canvas().setParseResult(toParseResult(conformanceGraph))
  })

  it('are not worked out again when the camera moves', () => {
    const { result } = renderHook(() => useEdgeCounts())
    const before = result.current
    act(() => canvas().setCameraPosition({ x: 9, y: 9, z: 9 }))
    expect(result.current).toBe(before)
    act(() => filters().toggleKind('calls'))
    expect(result.current).not.toBe(before)
  })
})

describe('the connection counts with a direction', () => {
  beforeEach(() => {
    canvas().reset()
    filters().resetFilter()
    canvas().setParseResult(toParseResult(conformanceGraph))
  })

  it('ignore it and the selection', () => {
    const { result } = renderHook(() => useEdgeCounts())
    const both = result.current
    act(() => filters().setDirection('out'))
    expect(result.current).toEqual(both)
    const directed = result.current
    act(() => canvas().selectNode('functionB'))
    expect(result.current).toBe(directed)
  })

  it.each([
    ['out', 'Uses only'],
    ['in', 'Used by only'],
  ] as const)('are not shown when only the direction %s is set', (direction, words) => {
    render(<Navigation />)
    act(() => filters().setDirection(direction))
    expect(chip()).toHaveTextContent(`${words} · Clear`)
    expect(chip()).not.toHaveTextContent('connections')
    expect(screen.getByRole('status')).toHaveTextContent(words)
    expect(chip()).toHaveAccessibleDescription(words)
  })

  it('stand beside the direction when something else hides connections', () => {
    render(<Navigation />)
    act(() => {
      filters().setDirection('in')
      filters().toggleKind('imports')
    })
    expect(chip()).toHaveTextContent('3 of 5 connections · Used by only · Clear')
  })
})
