import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useCanvasStore } from '../store'
import { useEdgeFilterStore } from '../edgeFilterStore'
import { conformanceGraph, toParseResult } from '../skins/conformanceFixtures'
import { EdgeTierControls } from './EdgeTierControls'

const filters = () => useEdgeFilterStore.getState()
const field = () => screen.getByRole('textbox', { name: 'Filter connections by path' })
const type = (value: string) => fireEvent.change(field(), { target: { value } })
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const NOTHING = 'No connection touches this path'

describe('the path and test file controls', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useCanvasStore.getState().reset()
    filters().resetFilter()
    useCanvasStore.getState().setParseResult(toParseResult(conformanceGraph))
    render(<EdgeTierControls />)
  })

  afterEach(() => vi.useRealTimers())

  it('takes no longer path than a link can carry', () => {
    expect(field()).toHaveAttribute('maxlength', '200')
  })

  it('changes the filter once, 150 ms after the last key', () => {
    const paths: string[] = []
    const unsubscribe = useEdgeFilterStore.subscribe(({ filter }) => paths.push(filter.path))

    type('s')
    wait(100)
    type('sr')
    wait(100)
    type('src')
    wait(149)
    expect(paths).toEqual([])
    wait(1)
    unsubscribe()

    expect(paths).toEqual(['src'])
    expect(field()).toHaveValue('src')
  })

  it('keeps the spaces the user types', () => {
    type('src ')
    wait(150)
    expect(field()).toHaveValue('src ')
  })

  it('shows a path that was set from outside', () => {
    act(() => filters().setPath('packages/api'))
    expect(field()).toHaveValue('packages/api')
  })

  it('is emptied by Clear filter', () => {
    type('src')
    wait(150)
    fireEvent.click(screen.getByRole('button', { name: 'Clear filter' }))
    expect(field()).toHaveValue('')
    wait(150)
    expect(filters().filter.path).toBe('')
  })

  it.each([
    ['the filter is cleared', () => filters().resetFilter()],
    ['another codebase clears the path', () => filters().setPath('')],
  ])('does not write a waiting text after %s', (_, clear) => {
    type('src')
    wait(100)
    act(clear)
    wait(200)

    expect(filters().filter.path).toBe('')
    expect(field()).toHaveValue('')
  })

  it('writes the same text again after a clear', () => {
    type('src')
    wait(150)
    act(() => filters().resetFilter())
    type('src')
    wait(150)
    expect(filters().filter.path).toBe('src')
  })

  it('says when no connection touches the path', () => {
    expect(screen.queryByText(NOTHING)).not.toBeInTheDocument()
    type('no/such/folder')
    wait(150)
    expect(screen.getByText(NOTHING)).toBeInTheDocument()
    type('src/beta')
    wait(150)
    expect(screen.queryByText(NOTHING)).not.toBeInTheDocument()
  })

  it('does not blame the path when another part of the filter hides what it touches', () => {
    act(() => {
      filters().toggleKind('imports')
      filters().setPath('lodash')
    })
    expect(screen.queryByText(NOTHING)).not.toBeInTheDocument()
  })

  it('switches test files off and on', () => {
    const checkbox = screen.getByRole('checkbox', { name: 'Hide test files' })
    expect(checkbox).not.toBeChecked()
    fireEvent.click(checkbox)
    expect(filters().filter.hideTests).toBe(true)
    fireEvent.click(checkbox)
    expect(filters().filter.hideTests).toBe(false)
  })
})
