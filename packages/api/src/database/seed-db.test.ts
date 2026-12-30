/**
 * Database Seeding Tests
 *
 * Tests for comprehensive database seeding functionality
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { seedDatabase } from './seed-db'
import * as queryUtils from './query-utils'

vi.mock('./query-utils')

describe('seedDatabase', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('does nothing in production', async () => {
    const saved = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try {
      await seedDatabase()
      expect(queryUtils.runQuery).not.toHaveBeenCalled()
    } finally {
      process.env.NODE_ENV = saved
    }
  })

  it('should be idempotent - skip existing data', async () => {
    // Mock: all data already exists
    vi.mocked(queryUtils.runQuery).mockImplementation(async (query: string) => {
      if (query.includes('MATCH') && !query.includes('count')) {
        return [{ id: 'existing-id' }] // Existing data
      }
      if (query.includes('count')) {
        return [{ count: 5 }] // Sufficient data exists
      }
      return []
    })

    await seedDatabase()

    const calls = vi.mocked(queryUtils.runQuery).mock.calls

    // Should not call any CREATE queries since data exists
    const createCalls = calls.filter(([query]) => query.includes('CREATE'))
    expect(createCalls.length).toBe(0)
  })

  it('makes dev-user a member of every seeded workspace, and every seeded repository belongs to one', async () => {
    vi.mocked(queryUtils.runQuery).mockImplementation(async (query: string) => {
      if (query.includes('count')) return [{ count: 3 }]
      return []
    })

    await seedDatabase()

    const calls = vi.mocked(queryUtils.runQuery).mock.calls
    const workspaces = calls
      .filter(([query]) => query.includes('CREATE (w:Workspace'))
      .map(([, params]) => params as { members: string; repositories: string })
    expect(workspaces.length).toBeGreaterThanOrEqual(3)
    for (const workspace of workspaces) {
      const members = JSON.parse(workspace.members) as Array<{ userId: string }>
      expect(members.map((m) => m.userId)).toContain('dev-user')
    }

    // The development API signs requests in as dev-user, so it must reach every sample repository,
    // through a link the seeder writes (not the workspace's writable `repositories` list)
    const linked = new Set(
      calls
        .filter(([query]) => query.includes('MERGE (w)-[:HAS_REPOSITORY]->(r)'))
        .map(([, params]) => (params as { repositoryId: string }).repositoryId)
    )
    const seededRepositories = calls
      .filter(([query]) => query.includes('CREATE (r:Repository'))
      .map(([, params]) => (params as { id: string }).id)
    expect(seededRepositories.length).toBeGreaterThanOrEqual(3)
    for (const id of seededRepositories) {
      expect(linked.has(id), id).toBe(true)
    }
  })

  it('adds the repository links even when everything was already seeded', async () => {
    vi.mocked(queryUtils.runQuery).mockImplementation(async (query: string) => {
      if (query.includes('count')) return [{ count: 5 }]
      if (query.includes('MATCH') && !query.includes('MERGE')) return [{ id: 'existing' }]
      return []
    })
    await seedDatabase()
    const merges = vi
      .mocked(queryUtils.runQuery)
      .mock.calls.filter(([query]) => query.includes('MERGE (w)-[:HAS_REPOSITORY]->(r)'))
    expect(merges.length).toBeGreaterThanOrEqual(3)
  })

  it('should fail validation if insufficient data created', async () => {
    vi.mocked(queryUtils.runQuery).mockImplementation(async (query: string) => {
      if (query.includes('MATCH') && !query.includes('count')) {
        return []
      }
      if (query.includes('count')) {
        return [{ count: 0 }] // No data - validation should fail
      }
      return []
    })

    await expect(seedDatabase()).rejects.toThrow(/Expected at least/)
  })

  it('should throw error if seeding fails', async () => {
    vi.mocked(queryUtils.runQuery).mockRejectedValueOnce(new Error('DB connection error'))

    await expect(seedDatabase()).rejects.toThrow('DB connection error')
  })
})
