/**
 * Keeps imports honest across restarts and crashes.
 *
 * Every import is owned by the API process that accepted it (`ownerInstanceId`, a random id
 * per process) and carries a lease (`leaseExpiresAt`). While a process runs it renews the
 * lease of its own pending and processing imports every third of the lease time, and touches
 * the `.owner` file of its clone folder (see import-scratch.ts).
 *
 * That is how a process tells its own work from another live process's work on the same
 * database or machine: an import whose lease is still valid, or a clone folder whose owner
 * file is fresh, belongs to a process that is alive and is never touched. Only an import whose
 * lease ran out, or a folder nobody has touched for two lease times, is taken as left behind
 * by a process that is gone. Imports from before leases existed have no lease; they count as
 * left behind once they have not changed for a whole lease time.
 */

import { runQuery } from '../database/query-utils'
import * as cache from '../cache/cache-utils'
import { buildCacheKey } from '../cache/cache-keys'
import { getApiConfig } from '../config'
import { logger } from '../logger'
import { deleteRepositoryGraph } from './graph-storage'
import { importScheduler, INTERRUPTED_MESSAGE } from './codebase-import'
import {
  cleanupStaleScratch,
  instanceId,
  prepareScratch,
  removeScratchSync,
  touchOwner,
} from './import-scratch'

let timer: NodeJS.Timeout | null = null

function leaseMs(): number {
  return getApiConfig().IMPORT_LEASE_SECONDS * 1000
}

/** When a lease started now ends, as an ISO time (they compare as text) */
export function leaseExpiry(now: number = Date.now()): string {
  return new Date(now + leaseMs()).toISOString()
}

/** Extends the lease of every import this process owns that is still pending or processing */
export async function renewLeases(): Promise<void> {
  await runQuery(
    `
    MATCH (c:Codebase {ownerInstanceId: $instanceId})
    WHERE c.status IN ['pending', 'processing']
    SET c.leaseExpiresAt = $leaseExpiresAt
    RETURN count(c) as renewed
    `,
    { instanceId, leaseExpiresAt: leaseExpiry() }
  )
}

interface InterruptedRow {
  id: string
  workspaceId: string
  stagingRepositoryId: string | null
}

async function failInterrupted(rows: InterruptedRow[]): Promise<void> {
  for (const row of rows) {
    // The half-written graph of an import that died: nothing else can reach it
    if (row.stagingRepositoryId) {
      await deleteRepositoryGraph(row.stagingRepositoryId).catch((error: unknown) =>
        logger.error('Failed to remove the graph of an interrupted import', {
          codebaseId: row.id,
          error: error instanceof Error ? error.message : String(error),
        })
      )
    }
    await Promise.all([
      cache.invalidate(buildCacheKey('codebase', row.id)),
      cache.invalidate(buildCacheKey('workspace', `${row.workspaceId}:codebases`)),
    ])
  }
}

const MARK_FAILED = `
  SET c.status = 'failed',
      c.error = $error,
      c.updatedAt = $now,
      c.progressPercentage = null,
      c.progressStage = null,
      c.progressMessage = null,
      c.progressFilesProcessed = null,
      c.progressTotalFiles = null
  WITH c, c.stagingRepositoryId as stagingRepositoryId
  SET c.stagingRepositoryId = null
  RETURN c.id as id, c.workspaceId as workspaceId, stagingRepositoryId
`

/**
 * Marks as failed the pending and processing imports whose owner is gone: lease ended, or
 * no lease and not changed for a lease time. Imports of live processes are not touched.
 *
 * @returns The ids of the codebases marked
 */
export async function failAbandonedImports(now: number = Date.now()): Promise<string[]> {
  const rows = await runQuery<InterruptedRow>(
    `
    MATCH (c:Codebase)
    WHERE c.status IN ['pending', 'processing']
      AND ((c.leaseExpiresAt IS NOT NULL AND c.leaseExpiresAt < $now)
        OR (c.leaseExpiresAt IS NULL AND c.updatedAt < $legacyCutoff))
    ${MARK_FAILED}
    `,
    {
      now: new Date(now).toISOString(),
      legacyCutoff: new Date(now - leaseMs()).toISOString(),
      error: INTERRUPTED_MESSAGE,
    }
  )
  await failInterrupted(rows)
  if (rows.length > 0) {
    logger.warn('Marked abandoned imports as failed', { count: rows.length })
  }
  return rows.map((row) => row.id)
}

/** Marks this process's own pending and processing imports as failed (it is stopping) */
export async function failOwnImports(): Promise<void> {
  const rows = await runQuery<InterruptedRow>(
    `
    MATCH (c:Codebase {ownerInstanceId: $instanceId})
    WHERE c.status IN ['pending', 'processing']
    ${MARK_FAILED}
    `,
    { instanceId, now: new Date().toISOString(), error: INTERRUPTED_MESSAGE }
  )
  await failInterrupted(rows)
}

async function removeLeftoverFolders(): Promise<void> {
  const removed = await cleanupStaleScratch({
    ownerStaleMs: leaseMs() * 2,
    legacyStaleMs: getApiConfig().PARSE_TIMEOUT_MS + 5 * 60_000,
  })
  if (removed.length > 0) logger.info('Removed leftover clone folders', { count: removed.length })
}

/**
 * Call once the database is connected. Cleans up what a previous process left, then keeps
 * this process's leases and folder marker fresh.
 */
export async function startImportRecovery(): Promise<void> {
  await prepareScratch()
  await removeLeftoverFolders()
  await failAbandonedImports()

  const beat = (): void => {
    void (async () => {
      try {
        await Promise.all([renewLeases(), touchOwner()])
        // A process killed a moment ago still looks alive for a while, so look again later
        await Promise.all([failAbandonedImports(), removeLeftoverFolders()])
      } catch (error) {
        logger.warn('Import lease upkeep failed', {
          error: error instanceof Error ? error.message : String(error),
        })
      }
    })()
  }
  timer = setInterval(beat, Math.floor(leaseMs() / 3))
  timer.unref()
}

/**
 * Stop for shutdown: end running imports, mark this process's imports failed so Retry works,
 * and remove this process's clone folder.
 */
export async function stopImportRecovery(): Promise<void> {
  if (timer) clearInterval(timer)
  timer = null
  await importScheduler.abortAll('shutdown')
  await failOwnImports().catch((error: unknown) =>
    logger.error('Could not mark imports as interrupted on shutdown', {
      error: error instanceof Error ? error.message : String(error),
    })
  )
  removeScratchSync()
}
