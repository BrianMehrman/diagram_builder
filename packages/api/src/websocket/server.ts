/**
 * WebSocket Server
 *
 * Real-time collaboration server using Socket.io
 * Handles:
 * - Session management (join/leave)
 * - Position synchronization (camera/cursor)
 * - Viewpoint updates
 * - Chat/notifications
 */

import { Server as SocketIOServer } from 'socket.io'
import type { Server as HTTPServer } from 'http'
import msgpackParser from 'socket.io-msgpack-parser'
import { authenticateSocket, type AuthenticatedSocket } from './auth'
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  UserPosition,
} from '@diagram-builder/core'
import { sessionManager } from './session-manager'
import { PositionBatcher } from './position-batcher'
import { createModuleLogger } from '../logger'
import { assertRepositoryAccess, assertWorkspaceMember } from '../services/access-control'
import { ForbiddenError, NotFoundError } from '../errors'
import { registerSessionEvictor } from './eviction'
import {
  parseJoin,
  parsePosition,
  parseViewpointCreated,
  parseViewpointId,
} from './payload-validation'

const log = createModuleLogger('websocket')

export type { ServerToClientEvents, ClientToServerEvents }

// Global position batcher instance
let positionBatcher: PositionBatcher | null = null
let cleanupTimer: NodeJS.Timeout | null = null

/** The longest a timer may wait */
const MAX_TIMER_MS = 2 ** 31 - 1

/** Origins the browser may connect from: the same list the REST API uses */
function allowedOrigins(): string[] {
  return (
    process.env.CORS_ORIGIN?.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean) ?? ['http://localhost:8742', 'http://localhost:5173']
  )
}

function rejectPayload(socket: AuthenticatedSocket): void {
  socket.emit('error', { message: 'Invalid request', code: 'INVALID_PAYLOAD' })
}

/**
 * Create and configure WebSocket server
 *
 * @param httpServer - HTTP server instance
 * @returns Configured Socket.IO server
 */
export function createWebSocketServer(
  httpServer: HTTPServer
): SocketIOServer<ClientToServerEvents, ServerToClientEvents> {
  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: allowedOrigins(),
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 60000,
    pingInterval: 25000,
    // Use MessagePack for binary serialization (AC-3)
    parser: msgpackParser,
  })

  // Create position batcher for performance optimization
  positionBatcher = new PositionBatcher(io, {
    batchWindowMs: 50,
  })

  // Apply authentication middleware
  io.use(authenticateSocket)

  // Access ended for these connections: they leave the session now, without a database query
  const evict = (connections: Array<[string, string]>): void => {
    for (const [socketId] of connections) {
      const socket = io.sockets.sockets.get(socketId) as AuthenticatedSocket | undefined
      if (!socket) continue
      socket.emit('error', {
        message: 'Your access to this workspace has ended',
        code: 'ACCESS_REVOKED',
      })
      handleSessionLeave(socket)
    }
  }
  registerSessionEvictor({
    member: (workspaceId, userId) => evict(sessionManager.getUserConnections(workspaceId, userId)),
    workspace: (workspaceId) => evict(sessionManager.getWorkspaceConnections(workspaceId)),
  })

  // Connection handler
  io.on('connection', (socket) => {
    const authSocket = socket as AuthenticatedSocket
    log.info('user connected', { userId: authSocket.userId, socketId: authSocket.id })
    let joinTickets = 0

    // The token decides how long this connection may last
    const expiry = setTimeout(
      () => {
        log.info('token expired, closing socket', { userId: authSocket.userId })
        authSocket.disconnect(true)
      },
      Math.min(Math.max(authSocket.tokenExpiresAt - Date.now(), 0), MAX_TIMER_MS)
    )
    expiry.unref()

    // Session join handler
    authSocket.on('session.join', (raw: unknown) => {
      const data = parseJoin(raw)
      if (!data) return rejectPayload(authSocket)
      const { workspaceId, repositoryId } = data
      // The check below is asynchronous. If the socket leaves, disconnects or asks to join again
      // meanwhile, this request is stale and must not register anyone.
      const ticket = ++joinTickets
      const isCurrent = (): boolean => authSocket.connected && ticket === joinTickets
      void (async () => {
        try {
          // Only members of the workspace (and of the repository's workspace) may join
          await assertWorkspaceMember(workspaceId, authSocket.userId)
          if (repositoryId) {
            await assertRepositoryAccess(repositoryId, authSocket.userId)
          }
          if (!isCurrent()) {
            log.info('stale session join dropped', { userId: authSocket.userId, workspaceId })
            return
          }

          const sessionId = repositoryId ? `${workspaceId}:${repositoryId}` : workspaceId

          // A socket is in one session: leave the one it was in before
          handleSessionLeave(authSocket, sessionId)

          // Join Socket.io room
          void authSocket.join(sessionId)

          // Register in session manager
          const session = sessionManager.joinSession(
            sessionId,
            authSocket,
            workspaceId,
            repositoryId
          )

          // Get all users in session
          const users = sessionManager.getSessionUsers(sessionId).map((u) => ({
            userId: u.userId,
            username: u.username,
            joinedAt: u.joinedAt,
          }))

          // Notify the joining user
          authSocket.emit('session.joined', { sessionId, users })

          // Notify other users in the session
          authSocket.to(sessionId).emit('session.userJoined', {
            userId: authSocket.userId,
            username: undefined, // Can be enhanced with user profile lookup
          })

          log.info('user joined session', {
            userId: authSocket.userId,
            sessionId,
            userCount: session.users.size,
          })
        } catch (error) {
          if (error instanceof ForbiddenError || error instanceof NotFoundError) {
            log.warn('session join denied', {
              userId: authSocket.userId,
              workspaceId,
              repositoryId,
            })
            authSocket.emit('error', {
              message: 'You do not have access to this workspace',
              code: 'FORBIDDEN',
            })
            return
          }
          // The message may carry database details: log it, tell the client nothing of it
          log.error('session join failed', {
            userId: authSocket.userId,
            workspaceId,
            error: error instanceof Error ? error.message : String(error),
          })
          authSocket.emit('error', {
            message: 'Failed to join session',
            code: 'SESSION_JOIN_ERROR',
          })
        }
      })()
    })

    // Session leave handler
    authSocket.on('session.leave', () => {
      joinTickets++ // cancels a join still being checked
      handleSessionLeave(authSocket)
    })

    // Position update handler (with batching)
    authSocket.on('position.update', (raw: unknown) => {
      const data = parsePosition(raw)
      if (!data) return rejectPayload(authSocket)
      try {
        const position: UserPosition = {
          userId: authSocket.userId,
          position: data.position,
          target: data.target,
          ...(data.color !== undefined && { color: data.color }),
          timestamp: Date.now(),
        }

        const session = sessionManager.updateUserPosition(authSocket, position)

        if (session && positionBatcher) {
          // Add to batch for performance (will be sent within 50ms)
          positionBatcher.addUpdate(session.sessionId, position)
        }
      } catch {
        authSocket.emit('error', {
          message: 'Failed to update position',
          code: 'POSITION_UPDATE_ERROR',
        })
      }
    })

    // Request all positions in session
    authSocket.on('positions.request', () => {
      const session = sessionManager.getSocketSession(authSocket.id)
      if (session) {
        const positions = sessionManager
          .getSessionUsers(session.sessionId)
          .filter((u) => u.position !== undefined)
          .map((u) => u.position as UserPosition)

        authSocket.emit('positions.sync', { positions })
      }
    })

    // Viewpoint events are relayed only for a socket that is still in a session
    authSocket.on('viewpoint.created', (raw: unknown) => {
      const data = parseViewpointCreated(raw)
      if (!data) return rejectPayload(authSocket)
      const session = sessionManager.getSocketSession(authSocket.id)
      if (session) {
        authSocket.to(session.sessionId).emit('viewpoint.created', {
          ...data,
          createdBy: authSocket.userId,
        })
      }
    })

    authSocket.on('viewpoint.updated', (raw: unknown) => {
      const data = parseViewpointId(raw)
      if (!data) return rejectPayload(authSocket)
      const session = sessionManager.getSocketSession(authSocket.id)
      if (session) {
        authSocket.to(session.sessionId).emit('viewpoint.updated', {
          ...data,
          updatedBy: authSocket.userId,
        })
      }
    })

    authSocket.on('viewpoint.deleted', (raw: unknown) => {
      const data = parseViewpointId(raw)
      if (!data) return rejectPayload(authSocket)
      const session = sessionManager.getSocketSession(authSocket.id)
      if (session) {
        authSocket.to(session.sessionId).emit('viewpoint.deleted', {
          ...data,
          deletedBy: authSocket.userId,
        })
      }
    })

    // Disconnect handler
    authSocket.on('disconnect', (reason) => {
      clearTimeout(expiry)
      joinTickets++
      log.info('user disconnected', { userId: authSocket.userId, reason })
      handleSessionLeave(authSocket)
    })

    // Error handler
    authSocket.on('error', (error: Error) => {
      log.error('socket error', { userId: authSocket.userId, error: error.message })
    })
  })

  // Periodic cleanup of stale sessions (every 10 minutes)
  if (cleanupTimer) clearInterval(cleanupTimer)
  cleanupTimer = setInterval(
    () => {
      const cleaned = sessionManager.cleanupStaleSessions(
        (socketId) => io.sockets.sockets.get(socketId)?.connected === true
      )
      if (cleaned > 0) {
        log.info('cleaned up stale sessions', { count: cleaned })
      }
    },
    10 * 60 * 1000
  )
  cleanupTimer.unref()

  return io
}

/**
 * Handle session leave for a socket
 */
function handleSessionLeave(socket: AuthenticatedSocket, keepSessionId?: string): void {
  const left = sessionManager.leaveSession(socket)
  if (!left || left.sessionId === keepSessionId) {
    return
  }

  // This connection no longer hears the room, whatever its user's other tabs are doing
  void socket.leave(left.sessionId)

  if (left.userLeft) {
    // The user's last tab is gone: drop a position still waiting to be sent, then tell the others
    positionBatcher?.removeUser(left.sessionId, socket.userId)
    socket.to(left.sessionId).emit('session.userLeft', { userId: socket.userId })
  }

  log.info('user left session', { userId: socket.userId, sessionId: left.sessionId })
}

/**
 * Get session statistics
 *
 * @returns Session stats
 */
export function getWebSocketStats() {
  return {
    sessions: sessionManager.getStats(),
    positionBatcher: positionBatcher?.getStats() || null,
  }
}

/**
 * Shutdown WebSocket server and flush pending updates
 */
export function shutdownWebSocketServer(): void {
  registerSessionEvictor(null)
  if (cleanupTimer) {
    clearInterval(cleanupTimer)
    cleanupTimer = null
  }
  if (positionBatcher) {
    log.info('flushing pending position updates')
    positionBatcher.flushAll()
    positionBatcher.clear()
    positionBatcher = null
  }
}
