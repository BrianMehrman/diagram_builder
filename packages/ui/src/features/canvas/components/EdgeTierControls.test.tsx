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

  const show = (count: number, path: string) => {
    useCanvasStore.getState().setParseResult(toRealisticParseResult(crossFolderCalls(count)))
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
})
