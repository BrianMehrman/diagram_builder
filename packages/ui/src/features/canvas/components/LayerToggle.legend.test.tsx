import { describe, it, expect, beforeEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { useCanvasStore, type ViewMode } from '../store'
import { LayerToggle } from './LayerToggle'

beforeEach(() => {
  useCanvasStore.getState().reset()
})

describe('visibility legend in LayerToggle', () => {
  it('shows below the overhead legend in the city layout', () => {
    render(<LayerToggle />)
    const overhead = screen.getByText('Overhead Wires')
    const legend = screen.getByRole('heading', { name: 'Method Visibility' })
    expect(
      overhead.compareDocumentPosition(legend) & window.Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    screen.getByText('Floors and rooms')
    expect(screen.getByRole('list', { name: 'Method Visibility' })).toBeTruthy()
  })

  it('is left out of the basic3d layout', () => {
    useCanvasStore.getState().setActiveLayout('basic3d')
    render(<LayerToggle />)
    expect(screen.queryByText('Method Visibility')).toBeNull()
    screen.getByText('Overhead Wires')
  })

  it('follows the skin without a reload', () => {
    render(<LayerToggle />)
    act(() => useCanvasStore.getState().setActiveSkin('gardener'))
    screen.getByText('Leaf clusters inside a tree')
    expect(screen.queryByText('Floors and rooms')).toBeNull()
    for (const label of ['Public', 'Protected', 'Private', 'Constructor']) screen.getByText(label)
  })

  it.each(['city', 'building', 'cell'] as ViewMode[])('shows with the camera in %s', (mode) => {
    useCanvasStore.getState().setDerivedViewMode(mode)
    render(<LayerToggle />)
    screen.getByText('Method Visibility')
  })
})
