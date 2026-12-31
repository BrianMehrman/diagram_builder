import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useCanvasStore } from '../store'
import { useEdgeFilterStore } from '../edgeFilterStore'
import { conformanceGraph, toParseResult } from '../skins/conformanceFixtures'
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

  it('says what is filtered', () => {
    act(() => {
      filters().toggleKind('imports')
      filters().setDirection('in')
    })
    expect(screen.getByRole('status')).toHaveTextContent('3 of 5 connections · Used by only')
  })

  it('is there while a filter is on, and clears it', () => {
    expect(chip()).not.toBeInTheDocument()
    act(() => filters().toggleKind('calls'))
    fireEvent.click(chip()!)
    expect(chip()).not.toBeInTheDocument()
    expect(filters().filter.kinds.calls).toBe(true)
  })

  it('is not there in the Basic 3D layout', () => {
    act(() => {
      filters().toggleKind('calls')
      canvas().setActiveLayout('basic3d')
    })
    expect(chip()).not.toBeInTheDocument()
  })

  it('says only the direction when nothing else is hidden', () => {
    act(() => filters().setDirection('out'))
    expect(chip()).toHaveTextContent(/^Uses only · Clear$/)
  })
})
