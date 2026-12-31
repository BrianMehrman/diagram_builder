import { beforeEach, describe, expect, it } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { useCanvasStore } from '../store'
import { useEdgeFilterStore } from '../edgeFilterStore'
import { toRealisticParseResult } from '../interior/interiorFixtures'
import { crossFolderCalls } from '../skins/farCallFixtures'
import { EdgeTierControls } from './EdgeTierControls'

const TOO_MANY = 'Too many calls to draw from far away. Make the path longer, or select something.'

describe('the note on calls that are drawn only from near', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
    useEdgeFilterStore.getState().resetFilter()
  })

  const show = (count: number, path: string, inside = 0) => {
    const graph = crossFolderCalls(count, inside)
    useCanvasStore.getState().setParseResult(toRealisticParseResult(graph))
    render(<EdgeTierControls />)
    act(() => useEdgeFilterStore.getState().setPath(path))
  }

  it('is shown when a path leaves more than 100 calls', () => {
    show(101, 'src/a')
    expect(screen.getByText(TOO_MANY)).toBeInTheDocument()
  })

  it.each([
    ['a path leaves 100 calls', 100, 'src/a'],
    ['there is no path', 101, ''],
  ])('is not shown when %s', (_, count, path) => {
    show(count, path)
    expect(screen.queryByText(TOO_MANY)).not.toBeInTheDocument()
  })

  it('does not count calls inside one folder, which the city does not draw from far', () => {
    show(11, 'src/a', 110)
    expect(screen.getByRole('checkbox', { name: 'Calls (121)' })).toBeInTheDocument()
    expect(screen.queryByText(TOO_MANY)).not.toBeInTheDocument()
  })

  it('stays when a node is selected', () => {
    show(101, 'src/a', 5)
    act(() => useCanvasStore.getState().selectNode('a0'))
    expect(screen.getByText(TOO_MANY)).toBeInTheDocument()
  })

  it('is announced when it appears', () => {
    show(101, '')
    const regions = screen.getAllByRole('status')
    act(() => useEdgeFilterStore.getState().setPath('src/a'))
    expect(regions).toContain(screen.getByText(TOO_MANY).closest('[role="status"]'))
  })
})

describe('the checkboxes of the edge kinds', () => {
  it('are named by their label, with the number of connections', () => {
    useCanvasStore.getState().reset()
    useEdgeFilterStore.getState().resetFilter()
    useCanvasStore.getState().setParseResult(toRealisticParseResult(crossFolderCalls(3)))
    render(<EdgeTierControls />)

    for (const name of ['Calls (3)', 'Imports (0)', 'Inheritance (0)']) {
      expect(screen.getByRole('checkbox', { name })).toBeChecked()
    }
  })
})
