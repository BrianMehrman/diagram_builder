// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { useCollaborationStore } from './store'
import { useCanvasStore } from '../canvas/store'

type Handler = (...args: never[]) => void

class FakeSocket {
  handlers = new Map<string, Handler>()
  connected = false
  emit = vi.fn()
  disconnect = vi.fn(() => {
    this.connected = false
  })
  on(event: string, handler: Handler) {
    this.handlers.set(event, handler)
    return this
  }
  receive(event: string, payload?: unknown) {
    this.handlers.get(event)?.(payload as never)
  }
}

let socket: FakeSocket
const connectCollaboration = vi.fn()
const resolveSocketAuth = vi.fn()

vi.mock('./connection', () => ({ connectCollaboration }))
vi.mock('./identity', () => ({ resolveSocketAuth }))

const { useCollaboration } = await import('./useCollaboration')
const store = () => useCollaborationStore.getState()

async function startSession() {
  store().joinSession('workspace-1')
  const hook = renderHook(() => useCollaboration('workspace-1'))
  await waitFor(() => expect(connectCollaboration).toHaveBeenCalled())
  return hook
}

describe('useCollaboration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    store().reset()
    useCanvasStore.getState().reset()
    socket = new FakeSocket()
    connectCollaboration.mockReturnValue(socket)
    resolveSocketAuth.mockResolvedValue({ token: 'jwt', userId: 'alice' })
  })

  it('does nothing until the user joins a session', () => {
    renderHook(() => useCollaboration('workspace-1'))
    expect(connectCollaboration).not.toHaveBeenCalled()
  })

  it('connects with the token and joins the workspace on every connect', async () => {
    await startSession()
    expect(connectCollaboration).toHaveBeenCalledWith('jwt')
    expect(store().currentUserId).toBe('alice')

    act(() => socket.receive('connect'))
    expect(socket.emit).toHaveBeenCalledWith('session.join', { workspaceId: 'workspace-1' })
    expect(store().isConnected).toBe(true)

    // A reconnect joins again
    socket.emit.mockClear()
    act(() => socket.receive('disconnect'))
    act(() => socket.receive('connect'))
    expect(socket.emit).toHaveBeenCalledWith('session.join', { workspaceId: 'workspace-1' })
  })

  it('mirrors who is present, uses the server event names, and removes avatars on leave', async () => {
    await startSession()
    act(() => socket.receive('connect'))
    act(() =>
      socket.receive('session.joined', {
        sessionId: 'workspace-1',
        users: [
          { userId: 'alice', joinedAt: 1 },
          { userId: 'bob', joinedAt: 2 },
        ],
      })
    )
    expect(Object.keys(store().users).sort()).toEqual(['alice', 'bob'])
    expect(socket.emit).toHaveBeenCalledWith('positions.request')

    act(() => socket.receive('session.userJoined', { userId: 'carol' }))
    expect(store().users['carol']).toBeDefined()

    act(() =>
      socket.receive('positions.sync', {
        positions: [
          {
            userId: 'bob',
            position: { x: 4, y: 5, z: 6 },
            target: { x: 0, y: 0, z: 0 },
            timestamp: 1,
          },
        ],
      })
    )
    expect(store().users['bob']?.position).toEqual({ x: 4, y: 5, z: 6 })

    act(() => socket.receive('session.userLeft', { userId: 'bob' }))
    expect(store().users['bob']).toBeUndefined()
  })

  it('removes the others when the connection drops', async () => {
    await startSession()
    act(() =>
      socket.receive('session.joined', { sessionId: 'w', users: [{ userId: 'bob', joinedAt: 1 }] })
    )
    act(() => socket.receive('disconnect'))
    expect(Object.keys(store().users)).toEqual(['alice'])
    expect(store().isConnected).toBe(false)
  })

  it('shares the camera after joining', async () => {
    await startSession()
    act(() => socket.receive('session.joined', { sessionId: 'w', users: [] }))
    expect(socket.emit).toHaveBeenCalledWith('position.update', expect.anything())
  })

  it('shows the refusal and leaves the session when access is denied', async () => {
    await startSession()
    act(() =>
      socket.receive('error', {
        message: 'You do not have access to this workspace',
        code: 'FORBIDDEN',
      })
    )
    expect(store().currentSession).toBeNull()
    expect(store().connectionError).toBe('You do not have access to this workspace')
    await waitFor(() => expect(socket.disconnect).toHaveBeenCalled())
  })

  it('reports a failed sign-in and does not connect', async () => {
    resolveSocketAuth.mockRejectedValue(new Error('Sign in to join a collaboration session'))
    store().joinSession('workspace-1')
    renderHook(() => useCollaboration('workspace-1'))
    await waitFor(() => expect(store().connectionError).toMatch(/Sign in/))
    expect(connectCollaboration).not.toHaveBeenCalled()
    expect(store().currentSession).toBeNull()
  })

  it('ends the session when the page goes away, so another workspace is not joined unasked', async () => {
    const { unmount } = await startSession()
    unmount()
    expect(store().currentSession).toBeNull()
    expect(store().currentUserId).toBeNull()
  })

  it('ends the session when the workspace changes', async () => {
    store().joinSession('workspace-1')
    const hook = renderHook(({ id }) => useCollaboration(id), {
      initialProps: { id: 'workspace-1' },
    })
    await waitFor(() => expect(connectCollaboration).toHaveBeenCalled())
    hook.rerender({ id: 'workspace-2' })
    expect(store().currentSession).toBeNull()
    expect(connectCollaboration).toHaveBeenCalledTimes(1)
  })

  it('asks for positions when someone joins, so a still user is drawn', async () => {
    await startSession()
    act(() => socket.receive('session.joined', { sessionId: 'w', users: [] }))
    socket.emit.mockClear()
    act(() => socket.receive('session.userJoined', { userId: 'bob' }))
    expect(socket.emit).toHaveBeenCalledWith('positions.request')
  })

  it('disconnects when the user leaves', async () => {
    await startSession()
    socket.connected = true
    act(() => store().leaveSession())
    await waitFor(() => expect(socket.disconnect).toHaveBeenCalled())
    expect(socket.emit).toHaveBeenCalledWith('session.leave')
  })
})
