import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { useCanvasStore } from '../store'
import { AtmosphereTogglePanel } from './AtmosphereTogglePanel'
import { HeightEncodingSelector } from './HeightEncodingSelector'
import { UNAVAILABLE_REASON } from './atmosphere/indicatorAvailability'
import type { ParseResult } from '@diagram-builder/core'

function load(properties: Record<string, unknown>, complexity?: number): void {
  const graph = {
    nodes: [
      {
        id: 'n',
        type: 'class',
        lod: 1,
        position: { x: 0, y: 0, z: 0 },
        metadata: {
          label: 'x',
          path: 'x.ts',
          properties,
          ...(complexity !== undefined && { complexity }),
        },
      },
    ],
    edges: [],
  }
  useCanvasStore.setState({ parseResult: { graph } as unknown as ParseResult })
}

beforeEach(() => {
  useCanvasStore.getState().reset()
  useCanvasStore.setState({ viewMode: 'city', parseResult: null })
})

describe('AtmosphereTogglePanel availability', () => {
  it('disables every control with a visible reason when nothing is loaded', () => {
    render(<AtmosphereTogglePanel />)
    for (const key of ['cranes', 'lighting', 'smog', 'deprecated'] as const) {
      const box = screen.getByTestId(`atmosphere-toggle-${key}`)
      expect(box).toBeDisabled()
      const reasonId = box.getAttribute('aria-describedby')
      expect(reasonId).toBeTruthy()
      expect(document.getElementById(reasonId as string)?.textContent).toBe(UNAVAILABLE_REASON[key])
    }
  })

  it('enables only the controls the graph has data for', () => {
    load({ changeCount: 3, isDeprecated: false }, 4)
    render(<AtmosphereTogglePanel />)
    expect(screen.getByTestId('atmosphere-toggle-cranes')).toBeEnabled()
    expect(screen.getByTestId('atmosphere-toggle-deprecated')).toBeEnabled()
    expect(screen.getByTestId('atmosphere-toggle-smog')).toBeEnabled()
    expect(screen.getByTestId('atmosphere-toggle-lighting')).toBeDisabled()
    expect(
      screen.getByTestId('atmosphere-toggle-cranes').getAttribute('aria-describedby')
    ).toBeNull()
  })

  it('shows a switched-on control as off while its data is missing', () => {
    useCanvasStore.getState().toggleAtmosphereOverlay('cranes')
    render(<AtmosphereTogglePanel />)
    expect(screen.getByTestId('atmosphere-toggle-cranes')).not.toBeChecked()
  })
})

describe('HeightEncodingSelector availability', () => {
  it('disables the change frequency option and explains it when there is no history', () => {
    render(<HeightEncodingSelector />)
    const option = screen.getByRole('option', { name: /Change Frequency/ })
    expect(option).toBeDisabled()
    const hint = screen.getByTestId('height-encoding-hint')
    expect(hint.textContent).toBe(UNAVAILABLE_REASON.churnHeight)
    expect(screen.getByLabelText('Building height encoding').getAttribute('aria-describedby')).toBe(
      hint.id
    )
  })

  it('enables it when the graph has change counts', () => {
    load({ changeCount: 0 })
    render(<HeightEncodingSelector />)
    expect(screen.getByRole('option', { name: /Change Frequency/ })).toBeEnabled()
    expect(screen.queryByTestId('height-encoding-hint')).toBeNull()
  })
})
