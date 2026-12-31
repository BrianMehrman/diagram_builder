/** Every control of the Tools panel does what it says: the real panel with the real stores */
import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { ParseResult } from '@diagram-builder/core'
import { useUIStore } from '../../shared/stores/uiStore'
import { useCanvasStore } from '../canvas/store'
import { useEdgeFilterStore } from '../canvas/edgeFilterStore'
import { conformanceGraph, toParseResult } from '../canvas/skins/conformanceFixtures'
import { RightPanel } from './RightPanel'

const store = () => useCanvasStore.getState()

/** One class with data for every indicator */
const parseResult = {
  graph: {
    nodes: [
      {
        id: 'n',
        type: 'class',
        lod: 1,
        position: { x: 0, y: 0, z: 0 },
        metadata: {
          label: 'x',
          path: 'x.ts',
          complexity: 3,
          properties: { changeCount: 1, testCoverage: 50, isDeprecated: false },
        },
      },
    ],
    edges: [],
  },
} as unknown as ParseResult

describe('controls of the Tools panel', () => {
  beforeEach(() => {
    localStorage.clear()
    store().reset()
    useEdgeFilterStore.getState().resetFilter()
    useCanvasStore.setState({ parseResult })
    useUIStore.getState().openRightPanel()
    render(<RightPanel />, { wrapper: MemoryRouter })
  })

  it('switches the layout and shows which one is on', () => {
    const city = screen.getByTestId('layout-switcher-city')
    const basic = screen.getByTestId('layout-switcher-basic3d')
    expect(city).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(basic)
    expect(store().activeLayout).toBe('basic3d')
    expect(basic).toHaveAttribute('aria-pressed', 'true')
    expect(city).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(city)
    expect(store().activeLayout).toBe('city')
  })

  it('sets the density', () => {
    fireEvent.change(screen.getByTestId('density-slider'), { target: { value: '0.2' } })
    expect(store().layoutDensity).toBe(0.2)
  })

  it('offers five meanings for the height, and uses the chosen one', () => {
    const select = within(screen.getByTestId('height-encoding-selector')).getByRole('combobox')
    expect(select).toHaveValue('methodCount')
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['Method Count', 'Dependencies', 'Lines of Code', 'Complexity', 'Change Frequency'])
    fireEvent.change(select, { target: { value: 'loc' } })
    expect(store().citySettings.heightEncoding).toBe('loc')
  })

  it('switches each atmosphere indicator by itself', () => {
    const keys = ['cranes', 'lighting', 'smog', 'deprecated'] as const
    const box = (key: string) => screen.getByTestId(`atmosphere-toggle-${key}`)
    for (const key of keys) expect(box(key)).not.toBeChecked()
    fireEvent.click(box('cranes'))
    fireEvent.click(box('deprecated'))
    expect(store().citySettings.atmosphereOverlays).toMatchObject({
      cranes: true,
      lighting: false,
      smog: false,
      deprecated: true,
    })
    expect(box('cranes')).toBeChecked()
    expect(box('smog')).not.toBeChecked()
    fireEvent.click(box('cranes'))
    expect(box('cranes')).not.toBeChecked()
    expect(box('deprecated')).toBeChecked()
  })

  it.each(['calls', 'imports', 'inheritance'] as const)('hides and shows the %s', (kind) => {
    const shown = () => useEdgeFilterStore.getState().filter.kinds[kind]
    const box = screen.getByTestId(`edge-kind-toggle-${kind}`)
    expect(box).toBeChecked()
    fireEvent.click(box)
    expect(box).not.toBeChecked()
    expect(shown()).toBe(false)
    fireEvent.click(box)
    expect(shown()).toBe(true)
  })

  it('shows how many connections of each kind the codebase has', () => {
    act(() => useCanvasStore.getState().setParseResult(toParseResult(conformanceGraph)))
    expect(screen.getByText('Calls (1)')).toBeInTheDocument()
    expect(screen.getByText('Imports (2)')).toBeInTheDocument()
    expect(screen.getByText('Inheritance (2)')).toBeInTheDocument()
  })

  it('shows no numbers without a graph', () => {
    act(() => store().clearWorkspaceData())
    const controls = within(screen.getByTestId('edge-tier-controls'))
    expect(controls.getByText('Calls')).toBeInTheDocument()
    expect(controls.getByText('Imports')).toBeInTheDocument()
  })

  it('offers to clear the filter only while one is set', () => {
    const clear = () => screen.queryByRole('button', { name: 'Clear filter' })
    expect(clear()).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('edge-kind-toggle-calls'))
    fireEvent.click(clear()!)
    expect(screen.getByTestId('edge-kind-toggle-calls')).toBeChecked()
    expect(clear()).not.toBeInTheDocument()
  })

  it('offers one direction of the selected node at a time, and keeps it', () => {
    const group = within(screen.getByRole('group', { name: 'Selected node' }))
    const pressed = () =>
      group
        .getAllByRole('button')
        .filter((button) => button.getAttribute('aria-pressed') === 'true')
        .map((button) => button.textContent)
    const direction = () => useEdgeFilterStore.getState().filter.direction
    expect(group.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Both',
      'Uses',
      'Used by',
    ])
    expect(pressed()).toEqual(['Both'])

    fireEvent.click(group.getByRole('button', { name: 'Used by' }))
    expect(pressed()).toEqual(['Used by'])
    expect(direction()).toBe('in')

    act(() => store().selectNode('n'))
    act(() => store().selectNode(null))
    expect(pressed()).toEqual(['Used by'])

    fireEvent.click(group.getByRole('button', { name: 'Uses' }))
    expect(direction()).toBe('out')
    fireEvent.click(group.getByRole('button', { name: 'Both' }))
    expect(direction()).toBe('both')
  })

  it('hides and shows the calls that were matched by name only', () => {
    const box = screen.getByRole('checkbox', { name: 'Hide uncertain calls' })
    expect(box).not.toBeChecked()
    expect(box.closest('label')).toHaveAttribute('title', 'Calls that were matched by name only')
    fireEvent.click(box)
    expect(box).toBeChecked()
    expect(useEdgeFilterStore.getState().filter.hideUncertain).toBe(true)
  })

  it('says where imports and inheritance are drawn', () => {
    expect(screen.getByText('Imports and inheritance run underground.')).toBeInTheDocument()
  })

  it('turns the transit map on and off', () => {
    const button = screen.getByTestId('transit-map-toggle')
    expect(button).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(store().citySettings.transitMapMode).toBe(true)
    fireEvent.click(button)
    expect(store().citySettings.transitMapMode).toBe(false)
  })

  it('shows the chosen level of detail', () => {
    fireEvent.click(screen.getByRole('button', { name: /^LOD 2/ }))
    expect(store().lodLevel).toBe(2)
    expect(screen.getByText('Level 2')).toBeInTheDocument()
  })
})
