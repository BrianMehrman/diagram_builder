/**
 * Collaboration Store
 *
 * State management for real-time collaboration sessions
 */

import { create } from 'zustand'
import type { UserPosition } from '@diagram-builder/core'
import type { Position3D } from '../../shared/types'

export interface User {
  id: string
  username: string
  color: string
  /** Where their camera is; null until the first position arrives */
  position: Position3D | null
  isActive: boolean
}

/** A user whose position is known, so they can be drawn */
export type PositionedUser = User & { position: Position3D }

export interface Session {
  id: string
  name: string
  userCount: number
}

/** A person the server reports as present */
export interface Member {
  userId: string
  username?: string
}

export interface CollaborationState {
  // Connection state
  isConnected: boolean
  connectionError: string | null

  // Session state
  currentSession: Session | null
  currentUserId: string | null

  // Users in session, including the local user
  users: Record<string, User>

  // Actions
  setConnected: (connected: boolean) => void
  setConnectionError: (error: string | null) => void
  /** Ask to join the session of this workspace; the connection hook does the rest */
  joinSession: (sessionId: string) => void
  /** Record who the local user is, once the sign-in is known */
  setIdentity: (userId: string) => void
  /** The server's list of who is present: replaces everyone but the local user */
  setMembers: (members: Member[]) => void
  addUser: (member: Member) => void
  removeUser: (userId: string) => void
  /** Other users' camera positions, applied in one update */
  applyPositions: (positions: UserPosition[]) => void
  /** Drop everyone but the local user (the connection was lost) */
  clearOthers: () => void
  leaveSession: () => void
  reset: () => void
}

const INITIAL_STATE = {
  isConnected: false,
  connectionError: null,
  currentSession: null,
  currentUserId: null,
  users: {},
}

const USER_COLORS = [
  '#ef4444', // red
  '#f59e0b', // amber
  '#10b981', // green
  '#0ea5e9', // blue
  '#8b5cf6', // purple
  '#ec4899', // pink
  '#14b8a6', // teal
  '#f97316', // orange
]

/** The same user gets the same colour in every browser, with nothing sent to agree on it */
export function getUserColor(userId: string): string {
  let hash = 0
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0
  }
  return USER_COLORS[hash % USER_COLORS.length] ?? '#6b7280'
}

function toUser(member: Member, previous?: User): User {
  return {
    id: member.userId,
    username: member.username ?? member.userId,
    color: getUserColor(member.userId),
    position: previous?.position ?? null,
    isActive: true,
  }
}

function withCount(session: Session | null, users: Record<string, User>): Session | null {
  return session ? { ...session, userCount: Object.keys(users).length } : null
}

/**
 * Collaboration store
 */
export const useCollaborationStore = create<CollaborationState>((set) => ({
  ...INITIAL_STATE,

  setConnected: (connected) => {
    set((state) => ({
      isConnected: connected,
      connectionError: connected ? null : state.connectionError,
    }))
  },

  setConnectionError: (error) => {
    set((state) => ({
      connectionError: error,
      isConnected: error ? false : state.isConnected,
    }))
  },

  joinSession: (sessionId) => {
    set({
      currentSession: { id: sessionId, name: sessionId, userCount: 0 },
      connectionError: null,
      users: {},
    })
  },

  setIdentity: (userId) => {
    set((state) => {
      const users = { ...state.users, [userId]: toUser({ userId }, state.users[userId]) }
      return {
        currentUserId: userId,
        users,
        currentSession: withCount(state.currentSession, users),
      }
    })
  },

  setMembers: (members) => {
    set((state) => {
      const users: Record<string, User> = {}
      const self = state.currentUserId ? state.users[state.currentUserId] : undefined
      if (self) users[self.id] = self
      for (const member of members) {
        if (member.userId === state.currentUserId) continue
        users[member.userId] = toUser(member, state.users[member.userId])
      }
      return { users, currentSession: withCount(state.currentSession, users) }
    })
  },

  addUser: (member) => {
    set((state) => {
      if (state.users[member.userId]) return state
      const users = { ...state.users, [member.userId]: toUser(member) }
      return { users, currentSession: withCount(state.currentSession, users) }
    })
  },

  removeUser: (userId) => {
    set((state) => {
      if (!state.users[userId] || userId === state.currentUserId) return state
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { [userId]: _removed, ...users } = state.users
      return { users, currentSession: withCount(state.currentSession, users) }
    })
  },

  applyPositions: (positions) => {
    set((state) => {
      let users = state.users
      for (const update of positions) {
        // Only people the server has told us are in the session: a position that arrives after
        // someone left must not bring them back
        const user = users[update.userId]
        if (!user || update.userId === state.currentUserId) continue
        users = { ...users, [update.userId]: { ...user, position: { ...update.position } } }
      }
      return users === state.users ? state : { users }
    })
  },

  clearOthers: () => {
    set((state) => {
      const self = state.currentUserId ? state.users[state.currentUserId] : undefined
      const users = self ? { [self.id]: self } : {}
      return { users, currentSession: withCount(state.currentSession, users) }
    })
  },

  leaveSession: () => {
    set((state) => ({ ...INITIAL_STATE, connectionError: state.connectionError }))
  },

  reset: () => {
    set(INITIAL_STATE)
  },
}))
