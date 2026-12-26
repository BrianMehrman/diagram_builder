/**
 * useCollaboration
 *
 * Keeps the collaboration socket in step with the store. While the user is in a session it
 * signs in, joins the workspace's session, mirrors who is present, and shares the camera.
 * Joining again after a lost connection is automatic: every `connect` sends `session.join`.
 */

import { useEffect } from 'react'
import { useCollaborationStore } from './store'
import { connectCollaboration } from './connection'
import { resolveSocketAuth } from './identity'
import { startPositionSender } from './positionSender'

declare global {
  interface Window {
    /** Development only: lets browser tests read who is in the session and where they are */
    __collaborationStore?: typeof useCollaborationStore.getState
  }
}

export function useCollaboration(workspaceId: string | null, repositoryId?: string): void {
  const inSession = useCollaborationStore((state) => state.currentSession !== null)

  // A session belongs to the page and workspace it was started on. Joining shares the camera,
  // so it is never carried over: leaving the page or changing workspace ends it.
  useEffect(() => {
    return () => {
      useCollaborationStore.getState().reset()
    }
  }, [workspaceId])

  useEffect(() => {
    if (!import.meta.env.DEV) return
    window.__collaborationStore = useCollaborationStore.getState
    return () => {
      delete window.__collaborationStore
    }
  }, [])

  useEffect(() => {
    if (!inSession || !workspaceId) return

    const store = useCollaborationStore.getState
    let cancelled = false
    let stopSending: (() => void) | null = null
    let cleanup: (() => void) | null = null

    void (async () => {
      try {
        const { token, userId } = await resolveSocketAuth()
        if (cancelled) return
        store().setIdentity(userId)

        const socket = connectCollaboration(token)

        socket.on('connect', () => {
          store().setConnected(true)
          socket.emit(
            'session.join',
            repositoryId ? { workspaceId, repositoryId } : { workspaceId }
          )
        })

        socket.on('disconnect', () => {
          store().setConnected(false)
          store().clearOthers()
          stopSending?.()
          stopSending = null
        })

        socket.on('connect_error', (error) => {
          store().setConnectionError(error.message)
        })

        socket.on('session.joined', ({ users }) => {
          store().setMembers(users)
          socket.emit('positions.request')
          stopSending?.()
          stopSending = startPositionSender(socket)
        })

        socket.on('session.userJoined', ({ userId: joined, username }) => {
          store().addUser(username ? { userId: joined, username } : { userId: joined })
          // Their first position may have been sent before we knew them; ask again
          socket.emit('positions.request')
        })

        socket.on('session.userLeft', ({ userId: left }) => {
          store().removeUser(left)
        })

        socket.on('positions.sync', ({ positions }) => {
          store().applyPositions(positions)
        })

        socket.on('position.update', (update) => {
          store().applyPositions([update])
        })

        socket.on('error', ({ message, code }) => {
          // Not allowed in this workspace: leave, and keep the reason on screen
          if (code === 'FORBIDDEN' || code === 'SESSION_JOIN_ERROR') {
            store().leaveSession()
          }
          store().setConnectionError(message)
        })

        cleanup = () => {
          stopSending?.()
          stopSending = null
          if (socket.connected) socket.emit('session.leave')
          socket.disconnect()
        }
        if (cancelled) cleanup()
      } catch (error) {
        store().leaveSession()
        store().setConnectionError(
          error instanceof Error ? error.message : 'Could not start collaboration'
        )
      }
    })()

    return () => {
      cancelled = true
      cleanup?.()
      store().setConnected(false)
    }
  }, [inSession, workspaceId, repositoryId])
}

export default useCollaboration
