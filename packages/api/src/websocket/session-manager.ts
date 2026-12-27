/**
 * Session Manager
 *
 * Manages multi-user collaboration sessions
 * Tracks active users, cursor positions, and session state
 */

import type { UserPosition } from '@diagram-builder/core'
import type { AuthenticatedSocket } from './auth'
import { wsActiveSessions } from '../observability/instrumentation'

/**
 * Active user in a session
 */
export interface SessionUser {
  userId: string
  /** Every open connection of this user (one per browser tab) */
  socketIds: Set<string>
  username?: string
  joinedAt: number
  lastActivity: number
  position?: UserPosition
}

/**
 * Collaboration session
 */
export interface Session {
  sessionId: string
  workspaceId: string
  repositoryId: string | undefined
  users: Map<string, SessionUser>
  createdAt: number
  lastActivity: number
}

/**
 * Session manager for handling multi-user collaboration
 */
export class SessionManager {
  private sessions: Map<string, Session> = new Map()
  /** The session each connection (browser tab) is in: one per socket, not per user */
  private socketToSession: Map<string, string> = new Map()

  /**
   * Create or join a session
   *
   * @param sessionId - Session identifier (typically workspaceId or workspaceId:repoId)
   * @param socket - Authenticated socket
   * @param workspaceId - Workspace ID
   * @param repositoryId - Optional repository ID
   * @returns Session object
   */
  joinSession(
    sessionId: string,
    socket: AuthenticatedSocket,
    workspaceId: string,
    repositoryId?: string
  ): Session {
    const now = Date.now()

    // Get or create session
    let session = this.sessions.get(sessionId)
    if (!session) {
      session = {
        sessionId,
        workspaceId,
        repositoryId: repositoryId || undefined,
        users: new Map(),
        createdAt: now,
        lastActivity: now,
      }
      this.sessions.set(sessionId, session)
    }

    // Add user to session; another tab of the same user joins the one entry
    const existing = session.users.get(socket.userId)
    const user: SessionUser = existing ?? {
      userId: socket.userId,
      socketIds: new Set(),
      joinedAt: now,
      lastActivity: now,
    }
    user.socketIds.add(socket.id)
    user.lastActivity = now

    session.users.set(socket.userId, user)
    session.lastActivity = now

    // Track this connection's session
    this.socketToSession.set(socket.id, sessionId)

    if (!existing) {
      wsActiveSessions.add(1, { repository_id: repositoryId ?? 'unknown' })
    }

    return session
  }

  /**
   * Leave the session this connection is in
   *
   * @param socket - Authenticated socket
   * @returns The session left, and whether the user left it altogether (false while another
   *   tab of the same user is still in it), or null when the socket was in no session
   */
  leaveSession(socket: AuthenticatedSocket): { sessionId: string; userLeft: boolean } | null {
    const sessionId = this.socketToSession.get(socket.id)
    if (!sessionId) {
      return null
    }
    this.socketToSession.delete(socket.id)

    const session = this.sessions.get(sessionId)
    const user = session?.users.get(socket.userId)
    if (!session || !user) {
      return { sessionId, userLeft: false }
    }

    user.socketIds.delete(socket.id)
    if (user.socketIds.size > 0) {
      return { sessionId, userLeft: false }
    }

    session.users.delete(socket.userId)
    session.lastActivity = Date.now()
    wsActiveSessions.add(-1, { repository_id: session.repositoryId ?? 'unknown' })

    // Clean up empty sessions
    if (session.users.size === 0) {
      this.sessions.delete(sessionId)
    }

    return { sessionId, userLeft: true }
  }

  /**
   * Update user's position in session
   *
   * @param socket - Authenticated socket
   * @param position - User's camera/cursor position
   * @returns Updated session or null
   */
  updateUserPosition(socket: AuthenticatedSocket, position: UserPosition): Session | null {
    const session = this.getSocketSession(socket.id)
    if (!session) {
      return null
    }

    const user = session.users.get(socket.userId)
    if (user) {
      user.position = {
        ...position,
        userId: socket.userId,
        timestamp: Date.now(),
      }
      user.lastActivity = Date.now()
      session.lastActivity = Date.now()
    }

    return session
  }

  /**
   * Get session by ID
   *
   * @param sessionId - Session identifier
   * @returns Session or undefined
   */
  getSession(sessionId: string): Session | undefined {
    return this.sessions.get(sessionId)
  }

  /**
   * Get the session a connection is in
   *
   * @param socketId - Socket ID
   * @returns Session or undefined
   */
  getSocketSession(socketId: string): Session | undefined {
    const sessionId = this.socketToSession.get(socketId)
    return sessionId ? this.sessions.get(sessionId) : undefined
  }

  /**
   * Get all active sessions
   *
   * @returns Array of sessions
   */
  getAllSessions(): Session[] {
    return Array.from(this.sessions.values())
  }

  /**
   * Get users in a session
   *
   * @param sessionId - Session identifier
   * @returns Array of users
   */
  getSessionUsers(sessionId: string): SessionUser[] {
    const session = this.sessions.get(sessionId)
    if (!session) {
      return []
    }
    return Array.from(session.users.values())
  }

  /**
   * Connections of one user in the sessions of a workspace
   *
   * @returns `[socketId, sessionId]` pairs
   */
  getUserConnections(workspaceId: string, userId: string): Array<[string, string]> {
    const found: Array<[string, string]> = []
    for (const session of this.sessions.values()) {
      if (session.workspaceId !== workspaceId) continue
      for (const socketId of session.users.get(userId)?.socketIds ?? []) {
        found.push([socketId, session.sessionId])
      }
    }
    return found
  }

  /**
   * Every connection in the sessions of a workspace
   *
   * @returns `[socketId, sessionId]` pairs
   */
  getWorkspaceConnections(workspaceId: string): Array<[string, string]> {
    const found: Array<[string, string]> = []
    for (const session of this.sessions.values()) {
      if (session.workspaceId !== workspaceId) continue
      for (const user of session.users.values()) {
        for (const socketId of user.socketIds) found.push([socketId, session.sessionId])
      }
    }
    return found
  }

  /**
   * Clean up stale sessions (no activity for > 1 hour).
   * A connection that is still open stays: someone watching without moving is not stale.
   *
   * @param isConnected - Whether a socket is still open
   */
  cleanupStaleSessions(isConnected: (socketId: string) => boolean = () => false): number {
    const now = Date.now()
    const staleThreshold = 60 * 60 * 1000 // 1 hour
    let cleaned = 0

    for (const [sessionId, session] of this.sessions.entries()) {
      if (now - session.lastActivity <= staleThreshold) continue

      for (const [userId, user] of session.users.entries()) {
        for (const socketId of [...user.socketIds]) {
          if (isConnected(socketId)) continue
          user.socketIds.delete(socketId)
          this.socketToSession.delete(socketId)
        }
        if (user.socketIds.size === 0) {
          session.users.delete(userId)
          wsActiveSessions.add(-1, { repository_id: session.repositoryId ?? 'unknown' })
        }
      }

      if (session.users.size === 0) {
        this.sessions.delete(sessionId)
        cleaned++
      }
    }

    return cleaned
  }

  /**
   * Get session statistics
   *
   * @returns Session stats
   */
  getStats(): {
    totalSessions: number
    totalUsers: number
    averageUsersPerSession: number
  } {
    const totalSessions = this.sessions.size
    let totalUsers = 0

    for (const session of this.sessions.values()) {
      totalUsers += session.users.size
    }

    return {
      totalSessions,
      totalUsers,
      averageUsersPerSession: totalSessions > 0 ? totalUsers / totalSessions : 0,
    }
  }
}

// Singleton instance
export const sessionManager = new SessionManager()
