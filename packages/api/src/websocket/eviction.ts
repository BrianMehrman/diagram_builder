/**
 * Ends collaboration sessions when access ends.
 *
 * Services that change who may be in a workspace call these functions. They do not need to
 * know about sockets: the WebSocket server registers what actually does the work.
 * This acts on the sockets of this API process, which is where they live.
 */

export interface SessionEvictor {
  member(workspaceId: string, userId: string): void
  workspace(workspaceId: string): void
}

let evictor: SessionEvictor | null = null

export function registerSessionEvictor(next: SessionEvictor | null): void {
  evictor = next
}

/** A member was removed: their sockets leave every session of the workspace */
export function evictWorkspaceMember(workspaceId: string, userId: string): void {
  evictor?.member(workspaceId, userId)
}

/** The workspace was deleted: every socket leaves its sessions */
export function evictWorkspace(workspaceId: string): void {
  evictor?.workspace(workspaceId)
}
