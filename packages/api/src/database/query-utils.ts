/**
 * Neo4j Query Utilities
 *
 * Reusable functions for running Cypher queries with proper error handling
 * Enforces Neo4j naming conventions: PascalCase nodes, camelCase properties, UPPER_SNAKE_CASE relationships
 */

import { getDriver } from './neo4j-config'
import { Session, QueryResult, ManagedTransaction } from 'neo4j-driver'
import { createModuleLogger } from '../logger'

const log = createModuleLogger('neo4j')

/**
 * Run a single Cypher query with parameters
 *
 * @param cypher - Cypher query string
 * @param params - Query parameters
 * @returns Array of query results
 */
export async function runQuery<T = unknown>(
  cypher: string,
  params: Record<string, unknown> = {}
): Promise<T[]> {
  const driver = getDriver()
  const session: Session = driver.session()

  try {
    const result: QueryResult = await session.run(cypher, params)
    return result.records.map((record) => record.toObject()) as T[]
  } catch (error) {
    log.error('Neo4j query error', {
      error: error instanceof Error ? error.message : String(error),
      query: cypher,
      params,
    })
    throw error
  } finally {
    await session.close()
  }
}

/**
 * Run a query that writes, again when it collides with another one (the driver retries a
 * deadlock). The query must be safe to run twice. Its parameters are not logged: they can be large.
 */
export async function runWriteQuery<T = unknown>(
  cypher: string,
  params: Record<string, unknown> = {}
): Promise<T[]> {
  const session: Session = getDriver().session()
  try {
    return await session.executeWrite(async (tx: ManagedTransaction) => {
      const result = await tx.run(cypher, params)
      return result.records.map((record) => record.toObject()) as T[]
    })
  } catch (error) {
    log.error('Neo4j query error', {
      error: error instanceof Error ? error.message : String(error),
      query: cypher,
    })
    throw error
  } finally {
    await session.close()
  }
}

/**
 * Query result with single value
 */
interface SingleResult {
  result: number
}

/**
 * Run a query that returns a single value
 *
 * @param cypher - Cypher query string
 * @param params - Query parameters
 * @returns Single result value
 */
export async function runSingleQuery(
  cypher: string,
  params: Record<string, unknown> = {}
): Promise<number> {
  const results = await runQuery<SingleResult>(cypher, params)
  return results[0]?.result ?? 0
}

/**
 * Transaction query definition
 */
export interface TransactionQuery {
  cypher: string
  params?: Record<string, unknown>
}

/**
 * Run multiple queries in a single transaction
 * All queries succeed or all fail (atomic)
 *
 * @param queries - Array of queries to run
 */
export async function runTransaction(queries: TransactionQuery[]): Promise<void> {
  const driver = getDriver()
  const session: Session = driver.session()

  try {
    await session.executeWrite(async (tx: ManagedTransaction) => {
      for (const query of queries) {
        await tx.run(query.cypher, query.params || {})
      }
    })
  } catch (error) {
    log.error('Neo4j transaction error', {
      error: error instanceof Error ? error.message : String(error),
      queryCount: queries.length,
    })
    throw error
  } finally {
    await session.close()
  }
}
