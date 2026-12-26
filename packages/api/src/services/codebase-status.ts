/**
 * Writes the state of a codebase import: status, progress, and which API process owns it.
 */

import { runQuery } from '../database/query-utils'
import * as cache from '../cache/cache-utils'
import { buildCacheKey } from '../cache/cache-keys'
import type { UpdateCodebaseStatusInput, UpdateCodebaseProgressInput } from '../types/codebase'

async function invalidateCodebaseCaches(codebaseId: string, workspaceId: string): Promise<void> {
  await Promise.all([
    cache.invalidate(buildCacheKey('codebase', codebaseId)),
    cache.invalidate(buildCacheKey('workspace', `${workspaceId}:codebases`)),
  ])
}

/**
 * Update codebase status (internal use for parser callbacks)
 */
export async function updateCodebaseStatus(
  codebaseId: string,
  statusUpdate: UpdateCodebaseStatusInput
): Promise<void> {
  const rows = await runQuery(
    `
    MATCH (c:Codebase {id: $codebaseId})
    SET c.status = $status,
        c.error = $error,
        c.unparsedFileCount = $unparsedFileCount,
        c.repositoryId = $repositoryId,
        c.stagingRepositoryId = null,
        c.updatedAt = $updatedAt,
        c.progressPercentage = null,
        c.progressStage = null,
        c.progressMessage = null,
        c.progressFilesProcessed = null,
        c.progressTotalFiles = null
    RETURN c.workspaceId as workspaceId
    `,
    {
      codebaseId,
      status: statusUpdate.status,
      error: statusUpdate.error || null,
      unparsedFileCount: statusUpdate.unparsedFileCount ?? null,
      repositoryId: statusUpdate.repositoryId || null,
      updatedAt: new Date().toISOString(),
    }
  )

  if (rows.length > 0) {
    await invalidateCodebaseCaches(codebaseId, (rows[0] as { workspaceId: string }).workspaceId)
  }
}

/**
 * Update codebase import progress (internal use during import)
 *
 * @returns false when the codebase no longer exists (it was deleted during the import)
 */
export async function updateCodebaseProgress(
  codebaseId: string,
  progressUpdate: UpdateCodebaseProgressInput
): Promise<boolean> {
  const rows = await runQuery(
    `
    MATCH (c:Codebase {id: $codebaseId})
    SET c.progressPercentage = $percentage,
        c.progressStage = $stage,
        c.progressMessage = $message,
        c.progressFilesProcessed = $filesProcessed,
        c.progressTotalFiles = $totalFiles,
        c.updatedAt = $updatedAt
    RETURN c.workspaceId as workspaceId
    `,
    {
      codebaseId,
      percentage: progressUpdate.percentage,
      stage: progressUpdate.stage,
      message: progressUpdate.message,
      filesProcessed: progressUpdate.filesProcessed ?? null,
      totalFiles: progressUpdate.totalFiles ?? null,
      updatedAt: new Date().toISOString(),
    }
  )

  if (rows.length === 0) return false
  // Clients poll these, so they must see fresh progress
  await invalidateCodebaseCaches(codebaseId, (rows[0] as { workspaceId: string }).workspaceId)
  return true
}

/**
 * Records the repository an import is writing, before its first node is written. If the
 * process dies mid-import, recovery finds the half-written graph through this id.
 */
export async function markStagingRepository(
  codebaseId: string,
  repositoryId: string
): Promise<void> {
  await runQuery(
    `MATCH (c:Codebase {id: $codebaseId}) SET c.stagingRepositoryId = $repositoryId RETURN c.id as id`,
    { codebaseId, repositoryId }
  )
}
