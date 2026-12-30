/** One press of C changes the controls once, on every page with a canvas */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { useGlobalKeyboardShortcuts } from '../shared/hooks/useGlobalKeyboardShortcuts'
import { useUIStore } from '../shared/stores/uiStore'
import { Canvas3D } from '../features/canvas/Canvas3D'
import { useCanvasStore } from '../features/canvas/store'
import { CanvasPage } from './CanvasPage'

vi.mock('@react-three/fiber', async (importActual) => ({
  ...(await importActual<typeof import('@react-three/fiber')>()),
  Canvas: () => <div />,
}))

/** The canvas and the shortcuts together, as WorkspacePage has them */
function Workspace() {
  useGlobalKeyboardShortcuts({})
  return <Canvas3D />
}

const mode = () => useCanvasStore.getState().controlMode

describe('C', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
    useUIStore.getState().reset()
  })

  it.each([
    ['the workspace', <Workspace key="w" />],
    ['the canvas page', <CanvasPage key="c" />],
  ])('switches to Fly and back in %s', (_page, element) => {
    render(<MemoryRouter>{element}</MemoryRouter>)
    expect(mode()).toBe('orbit')
    fireEvent.keyDown(document.body, { key: 'c' })
    expect(mode()).toBe('fly')
    fireEvent.keyDown(document.body, { key: 'c' })
    expect(mode()).toBe('orbit')
  })

  it('leaves Ctrl+C to the browser', () => {
    render(<MemoryRouter children={<CanvasPage />} />)
    fireEvent.keyDown(document.body, { key: 'c', ctrlKey: true })
    expect(mode()).toBe('orbit')
  })
})
