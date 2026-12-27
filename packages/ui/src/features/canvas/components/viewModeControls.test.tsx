/**
 * The controls belong to the world, and the world is the same inside a building: none of them
 * goes away with the view mode (story 13-13).
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { useCanvasStore, type ViewMode } from '../store'
import { AtmosphereTogglePanel } from './AtmosphereTogglePanel'
import { DensitySlider } from './DensitySlider'
import { EdgeTierControls } from './EdgeTierControls'
import { HeightEncodingSelector } from './HeightEncodingSelector'
import { LayerToggle } from './LayerToggle'
import { SkinToggle } from './SkinToggle'
import type { ParseResult } from '@diagram-builder/core'

beforeEach(() => {
  localStorage.clear()
  useCanvasStore.getState().reset()
  useCanvasStore.setState({
    parseResult: { graph: { nodes: [], edges: [] } } as unknown as ParseResult,
  })
})

describe.each(['city', 'building', 'cell'] as ViewMode[])('with the camera in %s mode', (mode) => {
  beforeEach(() => useCanvasStore.getState().setDerivedViewMode(mode))

  it('shows the panel controls', () => {
    render(
      <>
        <AtmosphereTogglePanel />
        <DensitySlider />
        <EdgeTierControls />
        <HeightEncodingSelector />
        <LayerToggle />
      </>
    )
    expect(screen.getByTestId('atmosphere-toggle-panel')).toBeTruthy()
    expect(screen.getByTestId('edge-tier-controls')).toBeTruthy()
    expect(screen.getByTestId('height-encoding-selector')).toBeTruthy()
    expect(screen.getByRole('slider')).toBeTruthy()
    expect(screen.getByText('Overhead Wires')).toBeTruthy()
  })

  it('shows the skin buttons', () => {
    render(<SkinToggle />)
    expect(screen.getAllByRole('button').length).toBeGreaterThanOrEqual(2)
  })
})

describe('the debug layout', () => {
  it('has no skins to switch between', () => {
    useCanvasStore.getState().setActiveLayout('basic3d')
    const { container } = render(<SkinToggle />)
    expect(container.firstChild).toBeNull()
  })
})
