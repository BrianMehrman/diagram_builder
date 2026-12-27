/**
 * Runs one codebase import: parse in a child process, store the graph, record the outcome.
 *
 * An import can be stopped from outside (its codebase was deleted, or the API is shutting
 * down). It then removes whatever it wrote and stops; the clone folder is removed by the
 * parse runner.
 */

import { v4 as uuidv4 } from 'uuid'
import type { IVMGraph } from '@diagram-builder/core'
import { redactSecrets, type RepositoryConfig } from '@diagram-builder/parser'
import { runQuery } from '../database/query-utils'
import { getApiConfig } from '../config'
import { logger } from '../logger'
import { deleteRepositoryGraph, storeGraph } from './graph-storage'
import { runParseInChild } from './parse-runner'
import { ImportCancelledError, ImportScheduler } from './import-scheduler'
import {
  markStagingRepository,
  updateCodebaseProgress,
  updateCodebaseStatus,
} from './codebase-status'
import type { CreateCodebaseInput, UpdateCodebaseProgressInput } from '../types/codebase'

/** The imports of this process: at most IMPORT_CONCURRENCY run, the rest wait as pending */
export const importScheduler = new ImportScheduler(() => getApiConfig().IMPORT_CONCURRENCY)

export const INTERRUPTED_MESSAGE =
  'The import was interrupted because the server restarted. Use Retry to import again.'

/** An error message that is safe to log, store and return: no access token in it */
export function safeErrorMessage(error: unknown, input: CreateCodebaseInput): string {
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
export async function triggerParserImport(
  codebaseId: string,
  input: CreateCodebaseInput,
  location: string,
  signal: AbortSignal
): Promise<void> {
  const startTime = Date.now()
  logger.info('Starting parser import', { codebaseId, source: input.source, type: input.type })
  // Set once the graph starts to be written, so a failure can remove what was written
  let repositoryId: string | undefined

  // Every progress write is also a check that the import is still wanted
  const report = async (update: UpdateCodebaseProgressInput): Promise<void> => {
    signal.throwIfAborted()
    if (!(await updateCodebaseProgress(codebaseId, update))) {
      throw new ImportCancelledError('deleted')
    }
  }

  try {
    // Update status to processing
    await updateCodebaseStatus(codebaseId, { status: 'processing' })

    // Stage 1: Cloning/Loading (0-30%)
    await report({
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
    await report({
      percentage: 30,
      stage: 'parsing',
      message: 'Parsing repository...',
      totalFiles: 0,
      filesProcessed: 0,
    })

    // Parse in a child process: the API stays responsive, and the time limit really stops it
    const ivm = await runParseInChild(repoConfig, input.source.split('/').pop() || 'repository', {
      timeoutMs: getApiConfig().PARSE_TIMEOUT_MS,
      signal,
    })

    logger.info('Parser pipeline complete', {
      codebaseId,
      ivmNodes: ivm.nodes.length,
      ivmEdges: ivm.edges.length,
    })

    await report({
      percentage: 80,
      stage: 'graph-building',
      message: `Created ${ivm.nodes.length} visualization nodes`,
      totalFiles: ivm.nodes.length,
      filesProcessed: ivm.nodes.length,
    })

    // Stage 4: Storing in Neo4j (80-100%)
    const totalFiles = ivm.nodes.length
    await report({
      percentage: 80,
      stage: 'storing',
      message: 'Creating repository...',
      totalFiles,
      filesProcessed: 0,
    })

    // Create Repository node in Neo4j (use MERGE for idempotency)
    repositoryId = uuidv4()
    await markStagingRepository(codebaseId, repositoryId)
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
      report({
        percentage,
        stage: 'storing',
        message,
        totalFiles,
        filesProcessed: totalFiles,
      })
    )

    await report({
      percentage: 98,
      stage: 'storing',
      message: 'Linking codebase to repository...',
      totalFiles,
      filesProcessed: totalFiles,
    })

    // Link Codebase to Repository (use MERGE for idempotency)
    const linked = await runQuery(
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
    // Nothing to link to: the codebase was deleted while the graph was being written
    if (linked.length === 0) throw new ImportCancelledError('deleted')
    logger.info('Graph stored in Neo4j', { codebaseId, repositoryId })

    await report({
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
    if (error instanceof ImportCancelledError) {
      await removePartialGraph(codebaseId, repositoryId, input)
      if (error.reason === 'shutdown') {
        await updateCodebaseStatus(codebaseId, { status: 'failed', error: INTERRUPTED_MESSAGE })
      }
      logger.info('Import stopped', { codebaseId, reason: error.reason })
      return
    }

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
    await removePartialGraph(codebaseId, repositoryId, input)

    await updateCodebaseStatus(codebaseId, {
      status: 'failed',
      error: errorMessage,
    })
    throw new Error(errorMessage)
  }
}

/** Removes the graph an import began to write. A failure to do so is logged, not thrown. */
async function removePartialGraph(
  codebaseId: string,
  repositoryId: string | undefined,
  input: CreateCodebaseInput
): Promise<void> {
  if (!repositoryId) return
  await deleteRepositoryGraph(repositoryId).catch((cleanupError: unknown) => {
    logger.error('Failed to remove partial graph after a failed import', {
      codebaseId,
      repositoryId,
      error: safeErrorMessage(cleanupError, input),
    })
  })
}
