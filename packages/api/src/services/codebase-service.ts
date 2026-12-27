/**
 * Codebase Service
 *
 * Handles codebase import operations:
 * - Import codebase from local path or Git URL
 * - List codebases in workspace
 * - Get codebase by ID
 * - Delete codebase
 * - Update codebase status
 */

import { v4 as uuidv4 } from 'uuid'
import { runQuery } from '../database/query-utils'
import { deleteRepositoryGraph } from './graph-storage'
import { NotFoundError, ValidationError } from '../errors'
import { getApiConfig } from '../config'
import { buildImportSourcePolicy, validateImportSource } from './import-source'
import { importScheduler, safeErrorMessage, triggerParserImport } from './codebase-import'
import { instanceId } from './import-scratch'
import { leaseExpiry } from './import-recovery'
import * as cache from '../cache/cache-utils'
import { buildCacheKey } from '../cache/cache-keys'
import { logger } from '../logger'
import type { Codebase, CreateCodebaseInput, ImportProgress } from '../types/codebase'

// Callers outside this file know these by their old home
export { updateCodebaseProgress, updateCodebaseStatus } from './codebase-status'

/**
 * Import a codebase into a workspace
 */
export async function importCodebase(
  workspaceId: string,
  userId: string,
  input: CreateCodebaseInput
): Promise<Codebase> {
  // Refuse sources the server does not allow before anything is stored or logged
  const config = getApiConfig()
  const checked = await validateImportSource(input, buildImportSourcePolicy(config))
  const allowed: CreateCodebaseInput = { ...input, source: checked.source }

  logger.info('Importing codebase', {
    workspaceId,
    userId,
    source: allowed.source,
    type: input.type,
  })

  const codebaseId = uuidv4()
  const now = new Date().toISOString()

  // Create Codebase node and link to Workspace
  await runQuery(
    `
    CREATE (c:Codebase {
      id: $id,
      workspaceId: $workspaceId,
      source: $source,
      type: $type,
      branch: $branch,
      status: 'pending',
      error: null,
      repositoryId: null,
      ownerInstanceId: $ownerInstanceId,
      leaseExpiresAt: $leaseExpiresAt,
      importedAt: $importedAt,
      updatedAt: $updatedAt
    })
    WITH c
    MATCH (w:Workspace {id: $workspaceId})
    CREATE (w)-[:CONTAINS]->(c)
    RETURN c
    `,
    {
      id: codebaseId,
      workspaceId,
      source: allowed.source,
      type: input.type,
      branch: input.branch || null,
      ownerInstanceId: instanceId,
      leaseExpiresAt: leaseExpiry(),
      importedAt: now,
      updatedAt: now,
    }
  )

  // Invalidate workspace codebases cache
  const workspaceCodebasesKey = buildCacheKey('workspace', `${workspaceId}:codebases`)
  await cache.invalidate(workspaceCodebasesKey)

  // Queue the import: it starts when fewer than IMPORT_CONCURRENCY imports run, and shows as
  // pending until then. Its outcome is written to the codebase, so the request does not wait.
  scheduleImport(codebaseId, allowed, checked.location)

  const codebase: Codebase = {
    id: codebaseId,
    workspaceId,
    source: allowed.source,
    type: input.type,
    status: 'pending',
    importedAt: now,
    updatedAt: now,
  }
  if (input.branch) {
    codebase.branch = input.branch
  }
  return codebase
}

function scheduleImport(codebaseId: string, input: CreateCodebaseInput, location: string): void {
  importScheduler.schedule(codebaseId, async (signal) => {
    try {
      await triggerParserImport(codebaseId, input, location, signal)
    } catch (error) {
      // Already stored on the codebase; this only keeps the log complete
      logger.error('parser import failed', { codebaseId, error: safeErrorMessage(error, input) })
    }
  })
}

/**
 * Only a finished import is cached. A read can overlap the last write of an import: it would put
 * "processing" back after that write has cleared the cache, for as long as the entry lives.
 */
const isFinished = ({ status }: Codebase): boolean => status === 'completed' || status === 'failed'

/**
 * List all codebases in a workspace
 */
export async function listWorkspaceCodebases(workspaceId: string): Promise<Codebase[]> {
  // Check cache first
  const cacheKey = buildCacheKey('workspace', `${workspaceId}:codebases`)
  const cached = await cache.get<Codebase[]>(cacheKey)
  if (cached) {
    return cached
  }

  const rows = await runQuery(
    `
    MATCH (w:Workspace {id: $workspaceId})-[:CONTAINS]->(c:Codebase)
    OPTIONAL MATCH (c)-[:PARSED_INTO]->(r:Repository)
    RETURN c.id as id,
           c.workspaceId as workspaceId,
           c.source as source,
           c.type as type,
           c.branch as branch,
           c.status as status,
           c.error as error,
           c.unparsedFileCount as unparsedFileCount,
           r.id as repositoryId,
           c.importedAt as importedAt,
           c.updatedAt as updatedAt,
           c.progressPercentage as progressPercentage,
           c.progressStage as progressStage,
           c.progressMessage as progressMessage,
           c.progressFilesProcessed as progressFilesProcessed,
           c.progressTotalFiles as progressTotalFiles
    ORDER BY c.importedAt DESC
    `,
    { workspaceId }
  )

  interface CodebaseRow {
    id: string
    workspaceId: string
    source: string
    type: 'local' | 'git'
    branch: string | null
    status: 'pending' | 'processing' | 'completed' | 'failed'
    error: string | null
    unparsedFileCount: number | null
    repositoryId: string | null
    importedAt: string
    updatedAt: string
    progressPercentage: number | null
    progressStage: string | null
    progressMessage: string | null
    progressFilesProcessed: number | null
    progressTotalFiles: number | null
  }

  const codebases: Codebase[] = (rows as CodebaseRow[]).map((row) => {
    const codebase: Codebase = {
      id: row.id,
      workspaceId: row.workspaceId,
      source: row.source,
      type: row.type,
      status: row.status,
      importedAt: row.importedAt,
      updatedAt: row.updatedAt,
    }
    if (row.branch) codebase.branch = row.branch
    if (row.error) codebase.error = row.error
    if (row.unparsedFileCount) codebase.unparsedFileCount = row.unparsedFileCount
    if (row.repositoryId) codebase.repositoryId = row.repositoryId
    if (row.progressPercentage !== null && row.progressStage && row.progressMessage) {
      codebase.progress = {
        percentage: row.progressPercentage,
        stage: row.progressStage as ImportProgress['stage'],
        message: row.progressMessage,
        ...(row.progressFilesProcessed !== null && { filesProcessed: row.progressFilesProcessed }),
        ...(row.progressTotalFiles !== null && { totalFiles: row.progressTotalFiles }),
      }
    }
    return codebase
  })

  if (codebases.every(isFinished)) await cache.set(cacheKey, codebases)

  return codebases
}

/**
 * Get a specific codebase by ID
 */
export async function getCodebaseById(workspaceId: string, codebaseId: string): Promise<Codebase> {
  // Check cache first
  const cacheKey = buildCacheKey('codebase', codebaseId)
  const cached = await cache.get<Codebase>(cacheKey)
  // The key has no workspace in it, so a hit must still belong to the asked workspace
  if (cached && cached.workspaceId === workspaceId) {
    return cached
  }
  if (cached) {
    throw new NotFoundError(
      'Codebase not found',
      `Codebase ${codebaseId} not found in workspace ${workspaceId}`
    )
  }

  const rows = await runQuery(
    `
    MATCH (c:Codebase {id: $codebaseId})
    OPTIONAL MATCH (c)-[:PARSED_INTO]->(r:Repository)
    RETURN c.id as id,
           c.workspaceId as workspaceId,
           c.source as source,
           c.type as type,
           c.branch as branch,
           c.status as status,
           c.error as error,
           c.unparsedFileCount as unparsedFileCount,
           r.id as repositoryId,
           c.importedAt as importedAt,
           c.updatedAt as updatedAt,
           c.progressPercentage as progressPercentage,
           c.progressStage as progressStage,
           c.progressMessage as progressMessage,
           c.progressFilesProcessed as progressFilesProcessed,
           c.progressTotalFiles as progressTotalFiles
    `,
    { codebaseId }
  )

  if (rows.length === 0) {
    throw new NotFoundError('Codebase not found', `Codebase with ID ${codebaseId} does not exist`)
  }

  interface CodebaseRow {
    id: string
    workspaceId: string
    source: string
    type: 'local' | 'git'
    branch: string | null
    status: 'pending' | 'processing' | 'completed' | 'failed'
    error: string | null
    unparsedFileCount: number | null
    repositoryId: string | null
    importedAt: string
    updatedAt: string
    progressPercentage: number | null
    progressStage: string | null
    progressMessage: string | null
    progressFilesProcessed: number | null
    progressTotalFiles: number | null
  }

  const row = rows[0] as CodebaseRow

  // Verify codebase belongs to workspace
  if (row.workspaceId !== workspaceId) {
    throw new NotFoundError(
      'Codebase not found',
      `Codebase ${codebaseId} not found in workspace ${workspaceId}`
    )
  }

  const codebase: Codebase = {
    id: row.id,
    workspaceId: row.workspaceId,
    source: row.source,
    type: row.type,
    status: row.status,
    importedAt: row.importedAt,
    updatedAt: row.updatedAt,
  }
  if (row.branch) codebase.branch = row.branch
  if (row.error) codebase.error = row.error
  if (row.unparsedFileCount) codebase.unparsedFileCount = row.unparsedFileCount
  if (row.repositoryId) codebase.repositoryId = row.repositoryId
  if (row.progressPercentage !== null && row.progressStage && row.progressMessage) {
    codebase.progress = {
      percentage: row.progressPercentage,
      stage: row.progressStage as ImportProgress['stage'],
      message: row.progressMessage,
      ...(row.progressFilesProcessed !== null && { filesProcessed: row.progressFilesProcessed }),
      ...(row.progressTotalFiles !== null && { totalFiles: row.progressTotalFiles }),
    }
  }

  if (isFinished(codebase)) await cache.set(cacheKey, codebase)

  return codebase
}

/**
 * Delete a codebase
 * Removes the codebase node, associated repository, and all graph data
 */
export async function deleteCodebase(workspaceId: string, codebaseId: string): Promise<void> {
  // First verify codebase exists and belongs to workspace
  const codebase = await getCodebaseById(workspaceId, codebaseId)

  // Stop an import still waiting or running here, and wait until it has removed its clone
  // folder and whatever it wrote, so nothing is left behind once the codebase is gone
  await importScheduler.cancel(codebaseId, 'deleted')

  // If codebase has a repository, delete the repository and all its graph data
  if (codebase.repositoryId) {
    logger.info('Deleting repository and graph data', {
      codebaseId,
      repositoryId: codebase.repositoryId,
    })

    // Delete all nodes linked to the repository (File, Class, Function, etc.)
    // and the repository itself
    await deleteRepositoryGraph(codebase.repositoryId)

    logger.info('Repository and graph data deleted', {
      codebaseId,
      repositoryId: codebase.repositoryId,
    })
  }

  // Delete the codebase node
  await runQuery(
    `
    MATCH (c:Codebase {id: $codebaseId})
    DETACH DELETE c
    `,
    { codebaseId }
  )

  logger.info('Codebase deleted', { codebaseId, workspaceId })

  // Invalidate caches
  const codebaseCacheKey = buildCacheKey('codebase', codebaseId)
  const workspaceCodebasesKey = buildCacheKey('workspace', `${workspaceId}:codebases`)
  await Promise.all([cache.invalidate(codebaseCacheKey), cache.invalidate(workspaceCodebasesKey)])
}

/**
 * Retry a failed codebase import
 * Resets the codebase status to pending and re-triggers the parser
 */
export async function retryCodebaseImport(
  workspaceId: string,
  codebaseId: string
): Promise<{ success: boolean; status: string }> {
  // Get the codebase to verify it exists and get import config
  const codebase = await getCodebaseById(workspaceId, codebaseId)

  // Verify codebase is in failed state
  if (codebase.status !== 'failed') {
    throw new ValidationError(
      'Invalid request',
      `Cannot retry codebase with status "${codebase.status}". Only failed imports can be retried.`
    )
  }

  // The server's allowed sources may have changed since the first import
  const checked = await validateImportSource(
    {
      source: codebase.source,
      type: codebase.type,
      ...(codebase.branch && { branch: codebase.branch }),
    },
    buildImportSourcePolicy(getApiConfig())
  )

  logger.info('Retrying codebase import', {
    codebaseId,
    workspaceId,
    source: codebase.source,
  })

  // If there's an existing repository from a previous attempt, clean it up
  if (codebase.repositoryId) {
    logger.info('Cleaning up previous repository attempt', {
      codebaseId,
      repositoryId: codebase.repositoryId,
    })

    await deleteRepositoryGraph(codebase.repositoryId)
  }

  // Reset codebase status to pending
  await runQuery(
    `
    MATCH (c:Codebase {id: $codebaseId})
    SET c.status = 'pending',
        c.error = null,
        c.repositoryId = null,
        c.ownerInstanceId = $ownerInstanceId,
        c.leaseExpiresAt = $leaseExpiresAt,
        c.updatedAt = $updatedAt
    RETURN c
    `,
    {
      codebaseId,
      ownerInstanceId: instanceId,
      leaseExpiresAt: leaseExpiry(),
      updatedAt: new Date().toISOString(),
    }
  )

  // Invalidate caches
  const codebaseCacheKey = buildCacheKey('codebase', codebaseId)
  const workspaceCodebasesKey = buildCacheKey('workspace', `${workspaceId}:codebases`)
  await Promise.all([cache.invalidate(codebaseCacheKey), cache.invalidate(workspaceCodebasesKey)])

  // Re-trigger parser import
  const input: CreateCodebaseInput = {
    source: checked.source,
    type: codebase.type,
    ...(codebase.branch && { branch: codebase.branch }),
  }

  scheduleImport(codebaseId, input, checked.location)

  return { success: true, status: 'pending' }
}
