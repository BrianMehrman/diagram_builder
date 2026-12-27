/**
 * Placement Service
 *
 * Remembers where the files of an imported repository stand in the city, so that everyone sees
 * the same city, and the next import of the same source can continue from it.
 *
 * A placement is its own node, not linked to the repository: it must survive when someone
 * deletes an old import before making a new one. It is deleted with the workspace.
 */

import { runQuery, runWriteQuery } from '../database/query-utils'
import type { StoredPlacement } from '../validation/placement-schema'

/** Older placements of the same source are deleted */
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

const parse = (data: string | null | undefined): StoredPlacement | null =>
  data ? (JSON.parse(data) as StoredPlacement) : null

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
 * Keeps the first placement saved for a repository, so two people who open it at the same time
 * get the same city. Only a higher version replaces it. Returns the stored one, or null when the
 * repository has no codebase.
 */
export async function savePlacement(
  repositoryId: string,
  placement: StoredPlacement
): Promise<StoredPlacement | null> {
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
    // Not a plain SET: that would lock the node also when nothing changes
    FOREACH (_ IN CASE WHEN p.version < $version THEN [1] ELSE [] END |
      SET p.version = $version, p.data = $data)
    WITH p, workspaceId, source, branch
    RETURN p.data AS data, workspaceId, source, branch
    `,
    { repositoryId, version: placement.version, data: JSON.stringify(placement) }
  )
  if (!row) return null

  const { workspaceId, source, branch } = row
  await runWriteQuery(
    `
    MATCH (p:Placement {workspaceId: $workspaceId, source: $source, branch: $branch})
    WITH p ORDER BY p.importedAt DESC SKIP ${KEPT_PER_SOURCE}
    DELETE p
    `,
    { workspaceId, source, branch }
  )
  return parse(row.data)
}
