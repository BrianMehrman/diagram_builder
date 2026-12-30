/**
 * Placement Service
 *
 * Remembers where the files of an imported repository stand in the city, so that everyone sees
 * the same city, and the next import of the same source can continue from it.
 *
 * A placement is its own node, not linked to the repository: it must survive when someone
 * deletes an old import before making a new one. It is deleted with the workspace.
 */

import { isValidPlacement } from '@diagram-builder/core'
import { runQuery, runWriteQuery } from '../database/query-utils'
import type { StoredPlacement } from '../validation/placement-schema'

/** Placements of the same source beyond this many are deleted, unless their import still exists */
const KEPT_PER_SOURCE = 5

export interface PlacementResponse {
  /** Saved for this repository */
  own: StoredPlacement | null
  /** The newest of an earlier import of the same source */
  previous: StoredPlacement | null
}

// What a placement belongs to always comes from the codebase, never from the request.
// `null = null` is not true in Cypher, and local imports have no branch.
const MATCH_CODEBASE = `
  MATCH (c:Codebase)-[:PARSED_INTO]->(:Repository {id: $repositoryId})
  WITH c.workspaceId AS workspaceId, c.source AS source, coalesce(c.branch, '') AS branch,
       c.importedAt AS importedAt
  LIMIT 1`

/** Null for nothing, unreadable JSON, and a placement the app could not use */
const parse = (data: string | null | undefined): StoredPlacement | null => {
  if (!data) return null
  try {
    const value: unknown = JSON.parse(data)
    return isValidPlacement(value) ? (value as StoredPlacement) : null
  } catch {
    return null
  }
}

export async function getPlacement(repositoryId: string): Promise<PlacementResponse> {
  const [row] = await runQuery<{ own: string | null; previous: string | null }>(
    `
    ${MATCH_CODEBASE}
    OPTIONAL MATCH (own:Placement {repositoryId: $repositoryId})
    CALL (workspaceId, source, branch, importedAt) {
      OPTIONAL MATCH (p:Placement {workspaceId: workspaceId, source: source, branch: branch})
      WHERE p.importedAt < importedAt
      RETURN p.data AS previous
      ORDER BY p.importedAt DESC
      LIMIT 1
    }
    RETURN own.data AS own, previous
    `,
    { repositoryId }
  )
  return { own: parse(row?.own), previous: parse(row?.previous) }
}

/**
 * Keeps the first valid placement saved for a repository, so two people who open it at the same
 * time get the same city. One that is not valid (an older version, unreadable) is replaced by the
 * next valid one; the replacement only happens while the stored value is still the bad one that
 * was read, so a valid one saved in between is never overwritten. Returns the stored placement,
 * or null when the repository has no codebase (or what is stored is still not valid).
 */
export async function savePlacement(
  repositoryId: string,
  placement: StoredPlacement
): Promise<StoredPlacement | null> {
  const data = JSON.stringify(placement)
  const [row] = await runWriteQuery<{
    data: string
    workspaceId: string
    source: string
    branch: string
  }>(
    `
    ${MATCH_CODEBASE}
    MERGE (p:Placement {repositoryId: $repositoryId})
    ON CREATE SET p.workspaceId = workspaceId, p.source = source, p.branch = branch,
                  p.importedAt = importedAt, p.version = $version, p.data = $data
    RETURN p.data AS data, workspaceId, source, branch
    `,
    { repositoryId, version: placement.version, data }
  )
  if (!row) return null

  let stored = parse(row.data)
  if (!stored && isValidPlacement(placement)) {
    // Compare-and-set. The first SET takes the lock on the node, so `p.data` is read after any
    // other save has finished; then it is replaced only if it is still the bad value we read.
    await runWriteQuery(
      `
      MATCH (p:Placement {repositoryId: $repositoryId})
      SET p.casLock = true
      WITH p, p.data = $bad AS isStillBad
      SET p.data = CASE WHEN isStillBad THEN $data ELSE p.data END,
          p.version = CASE WHEN isStillBad THEN $version ELSE p.version END,
          p.casLock = null
      `,
      { repositoryId, bad: row.data, version: placement.version, data }
    )
    const [current] = await runQuery<{ data: string | null }>(
      'MATCH (p:Placement {repositoryId: $repositoryId}) RETURN p.data AS data',
      { repositoryId }
    )
    stored = parse(current?.data)
  }

  const { workspaceId, source, branch } = row
  // Past the kept number, only those whose import is gone
  await runWriteQuery(
    `
    MATCH (p:Placement {workspaceId: $workspaceId, source: $source, branch: $branch})
    WITH p ORDER BY p.importedAt DESC, p.repositoryId SKIP ${KEPT_PER_SOURCE}
    WHERE NOT EXISTS { (:Codebase)-[:PARSED_INTO]->(:Repository {id: p.repositoryId}) }
    DELETE p
    `,
    { workspaceId, source, branch }
  )
  return stored
}
