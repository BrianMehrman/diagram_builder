/**
 * Access control: workspace membership
 *
 * One check shared by the codebase, graph, export and viewpoint routes and by WebSocket sessions.
 * A user may use a workspace, and the repositories it holds, only when listed in its members.
 * Anything that cannot be tied to a workspace the user belongs to is denied.
 */

import { runQuery } from '../database/query-utils'
import { ForbiddenError, NotFoundError } from '../errors'
import { createModuleLogger } from '../logger'
import type { WorkspaceMember } from '../types/workspace'

const log = createModuleLogger('access-control')

interface MembersRow {
  members: string | null
}

function parseMembers(raw: string | null): WorkspaceMember[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as WorkspaceMember[]) : []
  } catch {
    // A workspace whose member list cannot be read has no members we can verify
    return []
  }
}

function includesUser(members: WorkspaceMember[], userId: string): boolean {
  return members.some((member) => member.userId === userId)
}

/**
 * Requires that the user is a member of the workspace.
 *
 * @throws NotFoundError when the workspace does not exist
 * @throws ForbiddenError (403) when the user is not a member
 */
export async function assertWorkspaceMember(
  workspaceId: string,
  userId: string | undefined
): Promise<void> {
  if (!userId) {
    throw new ForbiddenError('Access denied', 'User ID not found in token')
  }

  const rows = await runQuery<MembersRow>(
    'MATCH (w:Workspace {id: $workspaceId}) RETURN w.members AS members',
    { workspaceId }
  )

  if (rows.length === 0) {
    throw new NotFoundError(
      'Workspace not found',
      `Workspace with ID ${workspaceId} does not exist`
    )
  }

  if (!includesUser(parseMembers(rows[0]?.members ?? null), userId)) {
    log.warn('access denied to workspace', { workspaceId, userId })
    throw new ForbiddenError('Access denied', 'You do not have permission to access this workspace')
  }
}

type Role = WorkspaceMember['role']

/** The member lists of the workspaces that own the repository */
async function ownersOf(repositoryId: string): Promise<WorkspaceMember[][]> {
  const rows = await runQuery<MembersRow>(
    `
    MATCH (w:Workspace)
    WHERE EXISTS { (w)-[:CONTAINS]->(:Codebase)-[:PARSED_INTO]->(:Repository {id: $repositoryId}) }
       OR EXISTS { (w)-[:HAS_REPOSITORY]->(:Repository {id: $repositoryId}) }
    RETURN w.members AS members
    `,
    { repositoryId }
  )
  return rows.map((row) => parseMembers(row.members))
}

/**
 * Requires that the repository belongs to a workspace the user is a member of.
 * A workspace owns a repository when one of its codebases was parsed into it, or when the
 * workspace is linked to it with HAS_REPOSITORY (as seeded sample repositories are). The
 * workspace's own `repositories` list is NOT used: callers can write it. A repository that no
 * workspace owns is denied.
 *
 * @throws ForbiddenError (403) when the user has no access, including when no workspace owns it
 */
export async function assertRepositoryAccess(
  repositoryId: string,
  userId: string | undefined
): Promise<void> {
  await assertRepositoryRole(repositoryId, userId)
}

/**
 * Like assertRepositoryAccess, and the user must also have one of `roles` in at least one of the
 * workspaces that own the repository. A missing or unknown role has none. Without `roles`, any
 * member passes.
 *
 * @throws ForbiddenError (403) when no owning workspace gives the user a sufficient role
 */
export async function assertRepositoryRole(
  repositoryId: string,
  userId: string | undefined,
  roles?: readonly Role[]
): Promise<void> {
  if (!userId) {
    throw new ForbiddenError('Access denied', 'User ID not found in token')
  }

  const owners = await ownersOf(repositoryId)
  const memberships = owners.flatMap((members) => members.filter((m) => m.userId === userId))
  if (memberships.length > 0 && !roles) return
  if (memberships.some((member) => roles?.includes(member.role))) return

  const isMember = memberships.length > 0
  log.warn('access denied to repository', { repositoryId, userId, owners: owners.length, isMember })
  throw new ForbiddenError(
    'Access denied',
    isMember
      ? 'Your role in this workspace does not allow this'
      : 'You do not have permission to access this repository'
  )
}
