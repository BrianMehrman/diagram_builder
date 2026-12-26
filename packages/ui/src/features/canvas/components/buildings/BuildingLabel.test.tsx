import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { useCanvasStore } from '../../store'
import { BuildingLabel } from './BuildingLabel'

vi.mock('@react-three/drei', () => ({
  Text: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}))

describe('BuildingLabel', () => {
  afterEach(() => useCanvasStore.getState().reset())

  it('is hidden at city zoom, where it is too small to read', () => {
    useCanvasStore.getState().setLodLevel(1)
    render(<BuildingLabel>UserService</BuildingLabel>)
    expect(screen.queryByText('UserService')).toBeNull()
  })

  it('appears from LOD 2', () => {
    useCanvasStore.getState().setLodLevel(2)
    render(<BuildingLabel>UserService</BuildingLabel>)
    expect(screen.getByText('UserService')).toBeDefined()
  })
})
