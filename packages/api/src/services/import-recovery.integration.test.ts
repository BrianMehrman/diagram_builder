/**
 * Runs against a real Neo4j, because recovery lives in Cypher: which imports belong to a
 * process that is gone, and which to one that is still running.
 * Skipped unless NEO4J_INTEGRATION=1.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { v4 as uuidv4 } from 'uuid'

vi.mock('../cache/cache-utils', () => ({
  get: vi.fn().mockResolvedValue(null),
  set: vi.fn().mockResolvedValue(undefined),
  invalidate: vi.fn().mockResolvedValue(undefined),
}))

import { initializeDatabase } from '../database/init-db'
import { closeDriver } from '../database/neo4j-config'
import { runQuery } from '../database/query-utils'
import { instanceId } from './import-scratch'
import { failAbandonedImports, failOwnImports, renewLeases } from './import-recovery'
import { INTERRUPTED_MESSAGE } from './codebase-import'

describe.skipIf(process.env.NEO4J_INTEGRATION !== '1')('import recovery (real Neo4j)', () => {
  const workspaceId = `recovery-${uuidv4()}`
  const id = (name: string): string => `${workspaceId}-${name}`
  const future = (): string => new Date(Date.now() + 3_600_000).toISOString()
  const past = (): string => new Date(Date.now() - 3_600_000).toISOString()

  async function codebase(
    name: string,
    fields: { status: string; owner?: string; lease?: string; updatedAt?: string; staging?: string }
  ): Promise<void> {
    await runQuery(
      `CREATE (c:Codebase {id: $id, workspaceId: $workspaceId, source: '/x', type: 'local',
         status: $status, ownerInstanceId: $owner, leaseExpiresAt: $lease,
         updatedAt: $updatedAt, stagingRepositoryId: $staging})`,
      {
        id: id(name),
        workspaceId,
        status: fields.status,
        owner: fields.owner ?? null,
        lease: fields.lease ?? null,
        updatedAt: fields.updatedAt ?? new Date().toISOString(),
        staging: fields.staging ?? null,
      }
    )
  }

  async function read(name: string) {
    const rows = await runQuery<{ status: string; error: string | null; lease: string | null }>(
      `MATCH (c:Codebase {id: $id}) RETURN c.status as status, c.error as error, c.leaseExpiresAt as lease`,
      { id: id(name) }
    )
    return rows[0]
  }

  beforeAll(async () => {
    await initializeDatabase()
    const staged = `${workspaceId}-repo`
    await runQuery(
      `CREATE (r:Repository {id: $id})-[:CONTAINS]->(:File {id: $file, repositoryId: $id})`,
      {
        id: staged,
        file: `${staged}-file`,
      }
    )
    await codebase('live-other', { status: 'processing', owner: 'other-process', lease: future() })
    await codebase('dead-other', {
      status: 'processing',
      owner: 'dead-process',
      lease: past(),
      staging: staged,
    })
    await codebase('dead-pending', { status: 'pending', owner: 'dead-process', lease: past() })
    await codebase('mine', { status: 'pending', owner: instanceId, lease: past() })
    await codebase('legacy-old', { status: 'processing', updatedAt: past() })
    await codebase('legacy-new', { status: 'processing' })
    await codebase('done', { status: 'completed', owner: 'dead-process', lease: past() })
  })

  afterAll(async () => {
    await runQuery(`MATCH (n) WHERE n.workspaceId = $w OR n.repositoryId = $r DETACH DELETE n`, {
      w: workspaceId,
      r: `${workspaceId}-repo`,
    })
    await runQuery(`MATCH (r:Repository {id: $r}) DETACH DELETE r`, { r: `${workspaceId}-repo` })
    await closeDriver()
  })

  it('marks as failed only the imports whose owner is gone', async () => {
    // "mine" has a lease that ran out too: this process is alive, so it renews first
    await renewLeases()
    const marked = await failAbandonedImports()

    expect(marked).toEqual(
      expect.arrayContaining([id('dead-other'), id('dead-pending'), id('legacy-old')])
    )
    expect(marked).not.toContain(id('live-other'))
    expect(marked).not.toContain(id('mine'))
    expect(marked).not.toContain(id('legacy-new'))
    expect(marked).not.toContain(id('done'))

    expect((await read('dead-other'))?.status).toBe('failed')
    expect((await read('dead-other'))?.error).toBe(INTERRUPTED_MESSAGE)
    expect((await read('live-other'))?.status).toBe('processing')
    expect((await read('mine'))?.status).toBe('pending')
    expect((await read('legacy-new'))?.status).toBe('processing')
    expect((await read('done'))?.status).toBe('completed')
  })

  it('removes the half-written graph of an abandoned import', async () => {
    const rows = await runQuery<{ n: number }>(
      `MATCH (n) WHERE n.id = $repo OR n.repositoryId = $repo RETURN count(n) as n`,
      { repo: `${workspaceId}-repo` }
    )
    expect(Number(rows[0]?.n)).toBe(0)
  })

  it('renews the lease of this process imports only', async () => {
    const before = (await read('live-other'))?.lease
    await renewLeases()

    expect(((await read('mine'))?.lease ?? '') > new Date().toISOString()).toBe(true)
    expect((await read('live-other'))?.lease).toBe(before)
  })

  it('on shutdown marks this process imports as failed and no other', async () => {
    await failOwnImports()

    expect((await read('mine'))?.status).toBe('failed')
    expect((await read('live-other'))?.status).toBe('processing')
  })
})
