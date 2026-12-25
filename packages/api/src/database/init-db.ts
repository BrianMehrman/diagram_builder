/**
 * Database Initialization
 *
 * Creates constraints and indexes for optimal query performance
 * All operations are idempotent (safe to run multiple times)
 *
 * CRITICAL: Neo4j Naming Conventions
 * - Node labels: PascalCase (:Repository, :File, :Class, :Function)
 * - Properties: camelCase (fileName, lineCount, createdAt)
 * - Relationships: UPPER_SNAKE_CASE (:CONTAINS, :DEPENDS_ON, :CALLS)
 */

import { runQuery } from './query-utils'
import { createModuleLogger } from '../logger'

const log = createModuleLogger('neo4j')

const CODE_ELEMENT_LABELS = ['File', 'Class', 'Function', 'Method', 'Interface']

/**
 * Initialize database with constraints and indexes
 * Safe to run multiple times (idempotent)
 */
export async function initializeDatabase(): Promise<void> {
  log.info('initializing Neo4j database')

  try {
    // Create unique constraints for node IDs
    await createConstraints()

    // Create indexes for frequently queried properties
    await createIndexes()

    log.info('Neo4j database initialized')
  } catch (error) {
    log.error('failed to initialize database', {
      error: error instanceof Error ? error.message : String(error),
    })
    throw error
  }
}

/**
 * Create unique constraints for node identifiers
 * Ensures data integrity and enables index-backed lookups
 */
async function createConstraints(): Promise<void> {
  await dropLegacyConstraints()

  const constraints = [
    'CREATE CONSTRAINT IF NOT EXISTS FOR (w:Workspace) REQUIRE w.id IS UNIQUE',
    'CREATE CONSTRAINT IF NOT EXISTS FOR (r:Repository) REQUIRE r.id IS UNIQUE',
  ]

  // Code element ids come from file paths, so they are unique per repository only
  for (const label of CODE_ELEMENT_LABELS) {
    constraints.push(
      `CREATE CONSTRAINT IF NOT EXISTS FOR (n:${label}) REQUIRE (n.repositoryId, n.id) IS UNIQUE`
    )
  }

  for (const constraint of constraints) {
    await runQuery(constraint)
  }

  log.info('constraints created')
}

/**
 * Drop the id-only constraints created by earlier versions.
 * They would reject a second import of the same source.
 */
async function dropLegacyConstraints(): Promise<void> {
  const legacy = await runQuery<{ name: string }>(
    `
    SHOW CONSTRAINTS YIELD name, labelsOrTypes, properties
    WHERE properties = ['id'] AND labelsOrTypes[0] IN $labels
    RETURN name
    `,
    { labels: CODE_ELEMENT_LABELS }
  )

  for (const { name } of legacy) {
    await runQuery(`DROP CONSTRAINT \`${name}\` IF EXISTS`)
    log.info('legacy constraint dropped', { name })
  }
}

/**
 * Create indexes for frequently queried properties
 * Improves query performance for name-based lookups
 */
async function createIndexes(): Promise<void> {
  const indexes = [
    'CREATE INDEX IF NOT EXISTS FOR (f:File) ON (f.fileName)',
    'CREATE INDEX IF NOT EXISTS FOR (c:Class) ON (c.name)',
    'CREATE INDEX IF NOT EXISTS FOR (fn:Function) ON (fn.name)',
  ]

  for (const index of indexes) {
    await runQuery(index)
  }

  log.info('indexes created')
}
