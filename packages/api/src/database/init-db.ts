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

const CODE_ELEMENT_LABELS = [
  'File',
  'Class',
  'Function',
  'Method',
  'Interface',
  'Enum',
  'Variable',
  'Module',
]

const SCHEMA_ATTEMPTS = 10
const SCHEMA_RETRY_MS = 50

/**
 * Initialize database with constraints and indexes
 * Safe to run multiple times (idempotent), and from several processes at once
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
 * True when another process is changing the schema at the same moment. IF NOT EXISTS does not
 * prevent this: two API replicas on an empty database can deadlock or both create one index.
 */
function isSchemaRace(error: unknown): boolean {
  if (!(error instanceof Error) || !('code' in error)) return false
  return (
    error.code === 'Neo.TransientError.Transaction.DeadlockDetected' ||
    error.code === 'Neo.ClientError.Schema.EquivalentSchemaRuleAlreadyExists'
  )
}

/** Run an idempotent schema statement, again if another process got in the way. */
async function runSchemaStatement(cypher: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await runQuery(cypher)
      return
    } catch (error) {
      if (attempt >= SCHEMA_ATTEMPTS || !isSchemaRace(error)) throw error
      log.info('schema changed by another process, retrying', { attempt })
      // The random part keeps replicas that collided from colliding again
      const delay = SCHEMA_RETRY_MS * attempt * (0.5 + Math.random())
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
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
    'CREATE CONSTRAINT IF NOT EXISTS FOR (p:Placement) REQUIRE p.repositoryId IS UNIQUE',
  ]

  // Code element ids come from file paths, so they are unique per repository only
  for (const label of CODE_ELEMENT_LABELS) {
    constraints.push(
      `CREATE CONSTRAINT IF NOT EXISTS FOR (n:${label}) REQUIRE (n.repositoryId, n.id) IS UNIQUE`
    )
  }

  for (const constraint of constraints) {
    await runSchemaStatement(constraint)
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
    await runSchemaStatement(`DROP CONSTRAINT \`${name}\` IF EXISTS`)
    log.info('legacy constraint dropped', { name })
  }
}

/**
 * Create indexes for frequently queried properties
 * Improves query performance for name-based lookups
 */
async function createIndexes(): Promise<void> {
  const indexes = [
    'CREATE INDEX IF NOT EXISTS FOR (p:Placement) ON (p.workspaceId)',
    'CREATE INDEX IF NOT EXISTS FOR (f:File) ON (f.fileName)',
    'CREATE INDEX IF NOT EXISTS FOR (c:Class) ON (c.name)',
    'CREATE INDEX IF NOT EXISTS FOR (fn:Function) ON (fn.name)',
  ]

  for (const index of indexes) {
    await runSchemaStatement(index)
  }

  log.info('indexes created')
}
