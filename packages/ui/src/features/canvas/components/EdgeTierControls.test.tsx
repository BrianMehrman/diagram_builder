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

  it('is announced when a path leaves more than 100 calls', () => {
    useCanvasStore.getState().setParseResult(toRealisticParseResult(crossFolderCalls(101)))
    render(<EdgeTierControls />)
    const regions = screen.getAllByRole('status')
    act(() => useEdgeFilterStore.getState().setPath('src/a'))
    expect(regions).toContain(screen.getByText(TOO_MANY).closest('[role="status"]'))
  })
})
