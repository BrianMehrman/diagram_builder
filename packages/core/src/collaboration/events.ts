/**
 * Collaboration protocol
 *
 * The one definition of the real-time collaboration events, shared by the API's Socket.IO
 * server and the UI's client. Both sides type their sockets with these interfaces, so a
 * renamed event or a changed payload is a compile error on whichever side was not updated.
 */

/** A point or direction in the 3D city */
export interface Vector3Like {
  x: number
  y: number
  z: number
}

/** Where a user's camera is and what it looks at */
export interface UserPosition {
  userId: string
  position: Vector3Like
  target: Vector3Like
  color?: string
  timestamp: number
}

/** A user present in a session */
export interface SessionMember {
  userId: string
  username?: string
  joinedAt: number
}

/** Error codes the server puts in the `error` event */
export type CollaborationErrorCode =
  | 'FORBIDDEN'
  | 'SESSION_JOIN_ERROR'
  | 'POSITION_UPDATE_ERROR'
  /** The user was removed from the workspace, or it was deleted: the session is over */
  | 'ACCESS_REVOKED'
  /** The server refused what was sent: wrong shape, too long, or not a finite number */
  | 'INVALID_PAYLOAD'

export interface ServerToClientEvents {
  // Session events
  'session.joined': (data: { sessionId: string; users: SessionMember[] }) => void
  'session.userJoined': (data: { userId: string; username?: string }) => void
  'session.userLeft': (data: { userId: string }) => void

  // Position sync
  'position.update': (data: UserPosition) => void
  'positions.sync': (data: { positions: UserPosition[] }) => void

  // Viewpoint events
  'viewpoint.created': (data: { viewpointId: string; name: string; createdBy: string }) => void
  'viewpoint.updated': (data: { viewpointId: string; updatedBy: string }) => void
  'viewpoint.deleted': (data: { viewpointId: string; deletedBy: string }) => void

  // Notifications
  notification: (data: { type: 'info' | 'warning' | 'error'; message: string }) => void

  // Error events
  error: (data: { message: string; code?: CollaborationErrorCode }) => void
}

export interface ClientToServerEvents {
  // Session management
  'session.join': (data: { workspaceId: string; repositoryId?: string }) => void
  'session.leave': () => void

  // Position updates
  'position.update': (data: { position: Vector3Like; target: Vector3Like; color?: string }) => void
  'positions.request': () => void

  // Viewpoint events (broadcast)
  'viewpoint.created': (data: { viewpointId: string; name: string }) => void
  'viewpoint.updated': (data: { viewpointId: string }) => void
  'viewpoint.deleted': (data: { viewpointId: string }) => void
}
