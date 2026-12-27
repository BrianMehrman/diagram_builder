/**
 * UserPresence Component Tests
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import UserPresence from './UserPresence'
import { useCollaborationStore } from './store'

describe('UserPresence', () => {
  beforeEach(() => {
    useCollaborationStore.getState().reset()
  })

  it('should render nothing when no users', () => {
    const { container } = render(<UserPresence />)
    expect(container.firstChild).toBeNull()
  })

  it('should render list of users', () => {
    useCollaborationStore.getState().joinSession('workspace-1')
    useCollaborationStore.getState().setIdentity('Alice')
    useCollaborationStore.getState().addUser({ userId: 'user-2', username: 'Bob' })

    render(<UserPresence />)

    expect(screen.getByText(/Alice/)).toBeTruthy()
    expect(screen.getByText(/Bob/)).toBeTruthy()
  })

  it('should indicate current user with (You)', () => {
    useCollaborationStore.getState().joinSession('workspace-1')
    useCollaborationStore.getState().setIdentity('Alice')
    render(<UserPresence />)

    expect(screen.getByText(/(You)/)).toBeTruthy()
  })

  it('should show user count', () => {
    useCollaborationStore.getState().joinSession('workspace-1')
    useCollaborationStore.getState().setIdentity('Alice')
    useCollaborationStore.getState().addUser({ userId: 'user-2', username: 'Bob' })

    render(<UserPresence />)
    expect(screen.getByText(/Users in Session/)).toBeTruthy()
  })

  it('should display user color', () => {
    useCollaborationStore.getState().joinSession('workspace-1')
    useCollaborationStore.getState().setIdentity('Alice')
    const { container } = render(<UserPresence />)

    const colorIndicator = container.querySelector('[style*="background-color"]')
    expect(colorIndicator).toBeTruthy()
  })
})
