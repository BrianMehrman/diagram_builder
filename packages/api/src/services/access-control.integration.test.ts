/**
 * Runs against a real Neo4j, because ownership of a repository is decided in Cypher, and drives a
 * real import through the parser child process.
 * Skipped unless NEO4J_INTEGRATION=1 (start one with: docker compose --profile infra up -d neo4j).
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import path from 'node:path'
import { v4 as uuidv4 } from 'uuid'

vi.mock('../cache/cache-utils', () => ({
  get: vi.fn().mockResolvedValue(null),
  set: vi.fn().mockResolvedValue(undefined),
  invalidate: vi.fn().mockResolvedValue(undefined),
}))

import { initializeDatabase } from '../database/init-db'
import { closeDriver } from '../database/neo4j-config'
import { runQuery } from '../database/query-utils'
import { resetApiConfig } from '../config'
import { ForbiddenError, NotFoundError } from '../errors'
import { assertRepositoryAccess, assertWorkspaceMember } from './access-control'
import { getCodebaseById, importCodebase } from './codebase-service'
import { getFullGraph } from './graph-service'

const FIXTURE = path.resolve(__dirname, '../../../../tests/fixtures/repositories/small-ts-repo')

const members = (...ids: string[]): string =>
  JSON.stringify(ids.map((userId) => ({ userId, role: 'owner', joinedAt: 'now' })))

describe.skipIf(process.env.NEO4J_INTEGRATION !== '1')('access control (real Neo4j)', () => {
  const created: string[] = []
  const id = (): string => {
    const value = uuidv4()
    created.push(value)
    return value
  }
  const savedEnv = { ...process.env }

  beforeAll(async () => {
    await initializeDatabase()
  })
  afterEach(async () => {
    process.env = { ...savedEnv }
    resetApiConfig()
    await runQuery(
      `MATCH (n) WHERE n.id IN $ids OR n.workspaceId IN $ids OR n.repositoryId IN $ids DETACH DELETE n`,
      { ids: created.splice(0) }
    )
  })
  afterAll(async () => {
    await closeDriver()
  })

  async function workspace(memberIds: string[], repositories: string[] = []): Promise<string> {
    const workspaceId = id()
    await runQuery(
      'CREATE (:Workspace {id: $id, members: $members, repositories: $repositories})',
      {
        id: workspaceId,
        members: members(...memberIds),
        repositories: JSON.stringify(repositories),
      }
    )
    return workspaceId
  }

  async function repositoryIn(workspaceId: string): Promise<string> {
    const repositoryId = id()
    const codebaseId = id()
    await runQuery(
      `MATCH (w:Workspace {id: $workspaceId})
       CREATE (w)-[:CONTAINS]->(c:Codebase {id: $codebaseId, workspaceId: $workspaceId})
       CREATE (c)-[:PARSED_INTO]->(:Repository {id: $repositoryId})`,
      { workspaceId, codebaseId, repositoryId }
    )
    return repositoryId
  }

  it('workspace: members pass, others get 403, unknown workspaces are 404', async () => {
    const w = await workspace(['alice'])
    await expect(assertWorkspaceMember(w, 'alice')).resolves.toBeUndefined()
    await expect(assertWorkspaceMember(w, 'mallory')).rejects.toBeInstanceOf(ForbiddenError)
    await expect(assertWorkspaceMember(uuidv4(), 'alice')).rejects.toBeInstanceOf(NotFoundError)
  })

  it('repository reached through a codebase: only that workspace’s members pass', async () => {
    const mine = await workspace(['alice'])
    const theirs = await workspace(['bob'])
    const repo = await repositoryIn(theirs)
    await expect(assertRepositoryAccess(repo, 'bob')).resolves.toBeUndefined()
    await expect(assertRepositoryAccess(repo, 'alice')).rejects.toBeInstanceOf(ForbiddenError)
    expect(mine).toBeDefined()
  })

  it('repository linked to the workspace with HAS_REPOSITORY (as seeded samples are)', async () => {
    const repo = id()
    await runQuery('CREATE (:Repository {id: $id})', { id: repo })
    const w = await workspace(['dev-user'])
    await runQuery(
      'MATCH (w:Workspace {id: $w}), (r:Repository {id: $repo}) MERGE (w)-[:HAS_REPOSITORY]->(r)',
      { w, repo }
    )
    await expect(assertRepositoryAccess(repo, 'dev-user')).resolves.toBeUndefined()
    await expect(assertRepositoryAccess(repo, 'mallory')).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('a repository that no workspace owns is denied, even to dev-user', async () => {
    const repo = id()
    await runQuery('CREATE (:Repository {id: $id})', { id: repo })
    await expect(assertRepositoryAccess(repo, 'dev-user')).rejects.toBeInstanceOf(ForbiddenError)
    await expect(assertRepositoryAccess(uuidv4(), 'dev-user')).rejects.toBeInstanceOf(
      ForbiddenError
    )
  })

  it('listing a repository id in the workspace`s own repositories grants nothing', async () => {
    const repo = id()
    await runQuery('CREATE (:Repository {id: $id})', { id: repo })
    await workspace(['alice'], [repo])
    await expect(assertRepositoryAccess(repo, 'alice')).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('a member of two workspaces that share a repository passes through either', async () => {
    const a = await workspace(['alice'])
    const b = await workspace(['bob'])
    const repo = await repositoryIn(a)
    await runQuery(
      `MATCH (w:Workspace {id: $b}), (r:Repository {id: $repo}) CREATE (w)-[:CONTAINS]->(:Codebase {id: $cb, workspaceId: $b})-[:PARSED_INTO]->(r)`,
      { b, repo, cb: id() }
    )
    await expect(assertRepositoryAccess(repo, 'alice')).resolves.toBeUndefined()
    await expect(assertRepositoryAccess(repo, 'bob')).resolves.toBeUndefined()
  })

  async function importAndWait(workspaceId: string) {
    process.env.NODE_ENV = 'test'
    const imported = await importCodebase(workspaceId, 'alice', { source: FIXTURE, type: 'local' })
    const codebaseId = imported.id
    let latest = await getCodebaseById(workspaceId, codebaseId)
    for (let i = 0; i < 300 && !['completed', 'failed'].includes(latest.status); i++) {
      await new Promise((r) => setTimeout(r, 200))
      latest = await getCodebaseById(workspaceId, codebaseId)
    }
    return { codebaseId, latest }
  }

  it('imports through the parser child process, then reads the graph back and checks access', async () => {
    const w = await workspace(['alice'])
    const { codebaseId, latest } = await importAndWait(w)
    created.push(codebaseId)
    expect(latest.status).toBe('completed')
    expect(latest.repositoryId).toBeDefined()
    created.push(latest.repositoryId as string)

    const graph = await getFullGraph(latest.repositoryId as string)
    expect(graph?.nodes.length).toBeGreaterThan(0)
    await expect(
      assertRepositoryAccess(latest.repositoryId as string, 'alice')
    ).resolves.toBeUndefined()
    await expect(
      assertRepositoryAccess(latest.repositoryId as string, 'mallory')
    ).rejects.toBeInstanceOf(ForbiddenError)
  }, 120000)

  it('a parse that exceeds PARSE_TIMEOUT_MS marks the codebase failed and leaves no graph', async () => {
    const w = await workspace(['alice'])
    process.env.PARSE_TIMEOUT_MS = '1'
    resetApiConfig()
    const { codebaseId, latest } = await importAndWait(w)
    created.push(codebaseId)
    expect(latest.status).toBe('failed')
    expect(latest.error).toMatch(/timed out/)
    expect(latest.repositoryId).toBeUndefined()
    const repos = await runQuery<{ n: number }>(
      'MATCH (:Codebase {id: $codebaseId})-[:PARSED_INTO]->(r:Repository) RETURN count(r) AS n',
      { codebaseId }
    )
    expect(Number(repos[0]?.n ?? 0)).toBe(0)
  }, 120000)
})
