/**
 * ViewModeRenderer Tests
 *
 * The world is always the same one: what the camera is inside of changes the HUD, not the scene.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { useCanvasStore } from '../store'
import { ViewModeRenderer } from './ViewModeRenderer'

vi.mock('../layouts', () => ({
  useLayout: () => ({ engine: { id: 'city', label: 'City', component: () => <p>the world</p> } }),
}))

describe('ViewModeRenderer', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
  })

  it.each(['city', 'building', 'cell'] as const)(
    'draws the same world when the camera is in %s mode',
    (mode) => {
      useCanvasStore.getState().setDerivedViewMode(mode)
      render(<ViewModeRenderer />)
      expect(screen.getByText('the world')).toBeTruthy()
    }
  )
})
