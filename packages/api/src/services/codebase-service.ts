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
import type { IVMGraph } from '@diagram-builder/core'
import { runQuery } from '../database/query-utils'
import { deleteRepositoryGraph, storeGraph } from './graph-storage'
import { NotFoundError, ValidationError } from '../errors'
import { redactSecrets, type RepositoryConfig } from '@diagram-builder/parser'
import { getApiConfig } from '../config'
import { buildImportSourcePolicy, validateImportSource } from './import-source'
import { runParseInChild } from './parse-runner'
import * as cache from '../cache/cache-utils'
import { buildCacheKey } from '../cache/cache-keys'
import { logger } from '../logger'
import type {
  Codebase,
  CreateCodebaseInput,
  UpdateCodebaseStatusInput,
  UpdateCodebaseProgressInput,
  ImportProgress,
} from '../types/codebase'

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
      importedAt: now,
      updatedAt: now,
    }
  )

  // Invalidate workspace codebases cache
  const workspaceCodebasesKey = buildCacheKey('workspace', `${workspaceId}:codebases`)
  await cache.invalidate(workspaceCodebasesKey)

  // Trigger async parser import (fire and forget - updates status when complete)
  void triggerParserImport(codebaseId, allowed, checked.location).catch((error: unknown) => {
    // Log error but don't fail the request
    logger.error('parser import failed', {
      codebaseId,
      error: safeErrorMessage(error, input),
    })
  })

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

/** An error message that is safe to log, store and return: no access token in it */
function safeErrorMessage(error: unknown, input: CreateCodebaseInput): string {
  const message = error instanceof Error ? error.message : 'Unknown error'
  return redactSecrets(message, [input.credentials?.token])
}

/** Files the parser kept in the graph without their contents */
function countUnparsedFiles(ivm: IVMGraph): number {
  return ivm.nodes.filter((node) => node.metadata.properties?.['parseError'] !== undefined).length
}

/**
 * Trigger async parser import (internal)
 * This runs in the background and updates codebase status
 */
async function triggerParserImport(
  codebaseId: string,
  input: CreateCodebaseInput,
  location: string
): Promise<void> {
  const startTime = Date.now()
  logger.info('Starting parser import', { codebaseId, source: input.source, type: input.type })
  // Set once the graph starts to be written, so a failure can remove what was written
  let repositoryId: string | undefined

  try {
    // Update status to processing
    await updateCodebaseStatus(codebaseId, { status: 'processing' })

    // Stage 1: Cloning/Loading (0-30%)
    await updateCodebaseProgress(codebaseId, {
      percentage: 0,
      stage: 'cloning',
      message: input.type === 'git' ? 'Cloning repository...' : 'Scanning directory...',
    })

    // Build parser config
    const repoConfig: RepositoryConfig = {
      ...(input.type === 'local' ? { path: location } : { url: location }),
      ...(input.branch && { branch: input.branch }),
      ...(input.credentials && {
        auth: {
          ...(input.credentials.token && { token: input.credentials.token }),
        },
      }),
    }

    // Run parser pipeline: scan → parse → graph (instrumented with OTEL spans + metrics)
    await updateCodebaseProgress(codebaseId, {
      percentage: 30,
      stage: 'parsing',
      message: 'Parsing repository...',
      totalFiles: 0,
      filesProcessed: 0,
    })

    // Parse in a child process: the API stays responsive, and the time limit really stops it
    const ivm = await runParseInChild(repoConfig, input.source.split('/').pop() || 'repository', {
      timeoutMs: getApiConfig().PARSE_TIMEOUT_MS,
    })

    logger.info('Parser pipeline complete', {
      codebaseId,
      ivmNodes: ivm.nodes.length,
      ivmEdges: ivm.edges.length,
    })

    await updateCodebaseProgress(codebaseId, {
      percentage: 80,
      stage: 'graph-building',
      message: `Created ${ivm.nodes.length} visualization nodes`,
      totalFiles: ivm.nodes.length,
      filesProcessed: ivm.nodes.length,
    })

    // Stage 4: Storing in Neo4j (80-100%)
    const totalFiles = ivm.nodes.length
    await updateCodebaseProgress(codebaseId, {
      percentage: 80,
      stage: 'storing',
      message: 'Creating repository...',
      totalFiles,
      filesProcessed: 0,
    })

    // Create Repository node in Neo4j (use MERGE for idempotency)
    repositoryId = uuidv4()
    await runQuery(
      `
      MERGE (r:Repository {id: $id})
      SET r.name = $name,
          r.rootPath = $rootPath,
          r.repositoryUrl = $repositoryUrl,
          r.branch = $branch,
          r.parsedAt = datetime(),
          r.type = $type,
          r.fileCount = $fileCount
      RETURN r
      `,
      {
        id: repositoryId,
        name: ivm.metadata.name,
        rootPath: ivm.metadata.rootPath,
        repositoryUrl: repoConfig.url ?? null,
        branch: repoConfig.branch ?? null,
        type: repoConfig.url ? 'git' : 'local',
        fileCount: ivm.nodes.length,
      }
    )

    // Store the graph (85-98%)
    await storeGraph(repositoryId, ivm, ({ percentage, message }) =>
      updateCodebaseProgress(codebaseId, {
        percentage,
        stage: 'storing',
        message,
        totalFiles,
        filesProcessed: totalFiles,
      })
    )

    await updateCodebaseProgress(codebaseId, {
      percentage: 98,
      stage: 'storing',
      message: 'Linking codebase to repository...',
      totalFiles,
      filesProcessed: totalFiles,
    })

    // Link Codebase to Repository (use MERGE for idempotency)
    await runQuery(
      `
      MATCH (c:Codebase {id: $codebaseId})
      MATCH (r:Repository {id: $repositoryId})
      MERGE (c)-[:PARSED_INTO]->(r)
      RETURN c, r
      `,
      {
        codebaseId,
        repositoryId,
      }
    )
    logger.info('Graph stored in Neo4j', { codebaseId, repositoryId })

    await updateCodebaseProgress(codebaseId, {
      percentage: 100,
      stage: 'storing',
      message: 'Import complete!',
      totalFiles,
      filesProcessed: totalFiles,
    })

    // Update codebase status to completed
    const unparsedFileCount = countUnparsedFiles(ivm)
    if (unparsedFileCount > 0) {
      logger.warn('Some files could not be parsed', { codebaseId, unparsedFileCount })
    }
    await updateCodebaseStatus(codebaseId, {
      status: 'completed',
      repositoryId,
      unparsedFileCount,
    })

    const duration = Date.now() - startTime
    logger.info('Parser import completed', {
      codebaseId,
      repositoryId,
      duration: `${duration}ms`,
      nodeCount: ivm.nodes.length,
      edgeCount: ivm.edges.length,
    })
  } catch (error) {
    // Update status to failed with error message (never with the access token)
    const errorMessage = safeErrorMessage(error, input)
    logger.error('Parser import failed', {
      codebaseId,
      error: errorMessage,
      stack:
        error instanceof Error && error.stack
          ? redactSecrets(error.stack, [input.credentials?.token])
          : undefined,
    })

    // Leave no partial graph behind
    if (repositoryId) {
      await deleteRepositoryGraph(repositoryId).catch((cleanupError: unknown) => {
        logger.error('Failed to remove partial graph after a failed import', {
          codebaseId,
          repositoryId,
          error: safeErrorMessage(cleanupError, input),
        })
      })
    }

    await updateCodebaseStatus(codebaseId, {
      status: 'failed',
      error: errorMessage,
    })
    throw new Error(errorMessage)
  }
}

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

  // Cache results (5-minute TTL)
  await cache.set(cacheKey, codebases)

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

  // Cache result (5-minute TTL)
  await cache.set(cacheKey, codebase)

  return codebase
}

/**
 * Delete a codebase
 * Removes the codebase node, associated repository, and all graph data
 */
export async function deleteCodebase(workspaceId: string, codebaseId: string): Promise<void> {
  // First verify codebase exists and belongs to workspace
  const codebase = await getCodebaseById(workspaceId, codebaseId)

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
        c.updatedAt = $updatedAt
    RETURN c
    `,
    {
      codebaseId,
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

  triggerParserImport(codebaseId, input, checked.location).catch((error) => {
    logger.error('Parser import retry failed', {
      codebaseId,
      error: safeErrorMessage(error, input),
    })
  })

  return { success: true, status: 'pending' }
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

  // Invalidate caches
  if (rows.length > 0) {
    const row = rows[0] as { workspaceId: string }
    const codebaseCacheKey = buildCacheKey('codebase', codebaseId)
    const workspaceCodebasesKey = buildCacheKey('workspace', `${row.workspaceId}:codebases`)
    await Promise.all([cache.invalidate(codebaseCacheKey), cache.invalidate(workspaceCodebasesKey)])
  }
}

/**
 * Update codebase import progress (internal use during import)
 */
export async function updateCodebaseProgress(
  codebaseId: string,
  progressUpdate: UpdateCodebaseProgressInput
): Promise<void> {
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

  // Invalidate caches so clients get fresh progress
  if (rows.length > 0) {
    const row = rows[0] as { workspaceId: string }
    const codebaseCacheKey = buildCacheKey('codebase', codebaseId)
    const workspaceCodebasesKey = buildCacheKey('workspace', `${row.workspaceId}:codebases`)
    await Promise.all([cache.invalidate(codebaseCacheKey), cache.invalidate(workspaceCodebasesKey)])
  }
}
