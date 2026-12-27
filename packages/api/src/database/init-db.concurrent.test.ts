/**
 * Several API replicas can start together on an empty database. Neo4j's IF NOT EXISTS does not
 * cover that: one of them gets a deadlock or "equivalent index already exists".
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./query-utils', () => ({ runQuery: vi.fn() }))

import { initializeDatabase } from './init-db'
import { runQuery } from './query-utils'

const DEADLOCK = 'Neo.TransientError.Transaction.DeadlockDetected'
const ALREADY_EXISTS = 'Neo.ClientError.Schema.EquivalentSchemaRuleAlreadyExists'

const neo4jError = (code: string): Error => Object.assign(new Error(code), { code })

/** Fails statements that start with `prefix`, `times` times, then lets them through. */
function failStatement(prefix: string, code: string, times: number): void {
  let left = times
  vi.mocked(runQuery).mockImplementation((cypher) => {
    if (cypher.startsWith(prefix) && left > 0) {
      left--
      return Promise.reject(neo4jError(code))
    }
    return Promise.resolve([])
  })
}

const callsStartingWith = (prefix: string): number =>
  vi.mocked(runQuery).mock.calls.filter(([cypher]) => cypher.startsWith(prefix)).length

describe('initializeDatabase while another process sets up the same database', () => {
  beforeEach(() => {
    vi.mocked(runQuery).mockReset()
  })

  it('retries a constraint that hit a deadlock', async () => {
    failStatement('CREATE CONSTRAINT', DEADLOCK, 2)
    await expect(initializeDatabase()).resolves.toBeUndefined()
    expect(callsStartingWith('CREATE CONSTRAINT')).toBe(11 + 2)
    expect(callsStartingWith('CREATE INDEX')).toBe(4)
  })

  it('retries an index that another process created at the same moment', async () => {
    failStatement('CREATE INDEX', ALREADY_EXISTS, 1)
    await expect(initializeDatabase()).resolves.toBeUndefined()
    expect(callsStartingWith('CREATE INDEX')).toBe(4 + 1)
  })

  it('does not retry other errors', async () => {
    failStatement('CREATE CONSTRAINT', 'Neo.ClientError.Schema.ConstraintCreationFailed', 1)
    await expect(initializeDatabase()).rejects.toThrow('ConstraintCreationFailed')
    expect(callsStartingWith('CREATE CONSTRAINT')).toBe(1)
  })

  it('gives up when the conflict does not end', async () => {
    vi.useFakeTimers()
    try {
      failStatement('CREATE CONSTRAINT', DEADLOCK, Infinity)
      const result = expect(initializeDatabase()).rejects.toThrow('DeadlockDetected')
      await vi.runAllTimersAsync()
      await result
      expect(callsStartingWith('CREATE CONSTRAINT')).toBe(10)
    } finally {
      vi.useRealTimers()
    }
  })
})
