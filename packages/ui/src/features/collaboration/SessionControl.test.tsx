/**
 * SessionControl Component Tests
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import SessionControl from './SessionControl'
import { useCollaborationStore } from './store'

describe('SessionControl', () => {
  beforeEach(() => {
    useCollaborationStore.getState().reset()
  })

  it('offers to join when not in a session', () => {
    render(<SessionControl workspaceId="workspace-1" />)
    expect(screen.getByText('Join Session')).toBeTruthy()
  })

  it("joins the open workspace's session with one click", () => {
    render(<SessionControl workspaceId="workspace-1" />)
    fireEvent.click(screen.getByText('Join Session'))
    expect(useCollaborationStore.getState().currentSession?.id).toBe('workspace-1')
  })

  it('shows the session, its user count and the connection state', () => {
    useCollaborationStore.getState().joinSession('workspace-1')
    useCollaborationStore.getState().setIdentity('alice')
    useCollaborationStore.getState().setConnected(true)
    render(<SessionControl workspaceId="workspace-1" />)

    expect(screen.getByText('Collaboration Session')).toBeTruthy()
    expect(screen.getByText('1 user in session')).toBeTruthy()
    expect(screen.getByTitle('Connected')).toBeTruthy()
    // Not a colour alone: the state is written out for screen readers
    expect(screen.getByRole('status').textContent).toBe('Connected')
  })

  it('shows a disconnected state', () => {
    useCollaborationStore.getState().joinSession('workspace-1')
    render(<SessionControl workspaceId="workspace-1" />)
    expect(screen.getByTitle('Disconnected')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('Disconnected')
  })

  it('leaves the session', () => {
    useCollaborationStore.getState().joinSession('workspace-1')
    render(<SessionControl workspaceId="workspace-1" />)
    fireEvent.click(screen.getByText('Leave Session'))
    expect(useCollaborationStore.getState().currentSession).toBeNull()
    expect(screen.getByText('Join Session')).toBeTruthy()
  })

  it('shows why joining was refused, after the session ended', () => {
    useCollaborationStore.getState().joinSession('workspace-1')
    useCollaborationStore.getState().leaveSession()
    useCollaborationStore.getState().setConnectionError('You do not have access to this workspace')
    render(<SessionControl workspaceId="workspace-1" />)

    expect(screen.getByRole('alert').textContent).toContain('You do not have access')
    expect(screen.getByText('Join Session')).toBeTruthy()
  })

  it('shows a connection error while in the session', () => {
    useCollaborationStore.getState().joinSession('workspace-1')
    useCollaborationStore.getState().setConnectionError('Authentication error')
    render(<SessionControl workspaceId="workspace-1" />)
    expect(screen.getByText('Authentication error')).toBeTruthy()
  })
})
