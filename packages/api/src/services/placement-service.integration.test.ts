/**
 * Runs against a real Neo4j, because which placement is found and kept is decided in Cypher.
 * Skipped unless NEO4J_INTEGRATION=1 (start one with: docker compose --profile infra up -d neo4j).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { v4 as uuidv4 } from 'uuid'
import { PLACEMENT_VERSION } from '@diagram-builder/core'

vi.mock('../cache/cache-utils', () => ({
  get: vi.fn().mockResolvedValue(null),
  set: vi.fn().mockResolvedValue(undefined),
  invalidate: vi.fn().mockResolvedValue(undefined),
  buildCacheKey: (...parts: string[]) => parts.join(':'),
}))

import { initializeDatabase } from '../database/init-db'
import { closeDriver } from '../database/neo4j-config'
import { runQuery, runSingleQuery } from '../database/query-utils'
import type { StoredPlacement } from '../validation/placement-schema'
import { getPlacement, savePlacement } from './placement-service'
import { deleteWorkspace } from './workspace-service'

const placement = (name: string, version = PLACEMENT_VERSION): StoredPlacement => ({
  version,
  plots: [[name, 1.25, -3, 4]],
  districts: [['.', 0, 6.283185307179586, 0, 16]],
  libraries: [['external:react', 36, 0]],
})

describe.skipIf(process.env.NEO4J_INTEGRATION !== '1')('placements (real Neo4j)', () => {
  let workspaceId: string
  const workspaces: string[] = []

  beforeAll(() => initializeDatabase())
  beforeEach(async () => {
    workspaceId = await workspace()
  })
  afterEach(async () => {
    const ids = workspaces.splice(0)
    await runQuery(
      `MATCH (n) WHERE n.id IN $ids OR n.workspaceId IN $ids
       OPTIONAL MATCH (n)-[:PARSED_INTO]->(r:Repository)
       DETACH DELETE n, r`,
      { ids }
    )
  })
  afterAll(() => closeDriver())

  async function workspace(): Promise<string> {
    const id = uuidv4()
    workspaces.push(id)
    await runQuery(
      `CREATE (:Workspace {id: $id, name: 'w', ownerId: 'alice', members: '[]',
        repositories: '[]', settings: '{}', sessionState: '{}', createdAt: 'x', updatedAt: 'x'})`,
      { id }
    )
    return id
  }

  /** An import on this day; returns its repository id */
  async function imported(
    day: number,
    { source = '/repo', branch = null as string | null, inWorkspace = workspaceId } = {}
  ): Promise<string> {
    const repositoryId = uuidv4()
    await runQuery(
      `MATCH (w:Workspace {id: $inWorkspace})
       CREATE (w)-[:CONTAINS]->(c:Codebase {id: $codebaseId, workspaceId: $inWorkspace,
         source: $source, branch: $branch, importedAt: $importedAt})
       CREATE (c)-[:PARSED_INTO]->(:Repository {id: $repositoryId})`,
      {
        inWorkspace,
        codebaseId: uuidv4(),
        source,
        branch,
        importedAt: `2026-01-${String(day).padStart(2, '0')}T00:00:00.000Z`,
        repositoryId,
      }
    )
    return repositoryId
  }

  it('returns nulls for a first import', async () => {
    expect(await getPlacement(await imported(1))).toEqual({ own: null, previous: null })
  })

  it.each([null, 'main'])(
    'returns the newest placement of the same source and branch as previous (branch %s)',
    async (branch) => {
      const [first, second, third] = [
        await imported(1, { branch }),
        await imported(2, { branch }),
        await imported(3, { branch }),
      ]
      await savePlacement(first, placement('first'))
      await savePlacement(second, placement('second'))
      expect(await getPlacement(third)).toEqual({ own: null, previous: placement('second') })
      expect(await getPlacement(second)).toEqual({
        own: placement('second'),
        previous: placement('first'),
      })
    }
  )

  it('does not return one of another workspace, source or branch', async () => {
    const other = await workspace()
    await savePlacement(await imported(1, { inWorkspace: other }), placement('workspace'))
    await savePlacement(await imported(1, { source: '/other' }), placement('source'))
    await savePlacement(await imported(1, { branch: 'dev' }), placement('branch'))
    expect((await getPlacement(await imported(2))).previous).toBeNull()
  })

  it('goes by import date, not by the time of saving', async () => {
    const [old, recent] = [await imported(1), await imported(2)]
    await savePlacement(recent, placement('recent'))
    await savePlacement(old, placement('old'))
    expect((await getPlacement(await imported(3))).previous).toEqual(placement('recent'))
  })

  it('gives an old import no placement of a later one', async () => {
    const [old, recent] = [await imported(1), await imported(2)]
    await savePlacement(recent, placement('recent'))
    expect(await getPlacement(old)).toEqual({ own: null, previous: null })
  })

  it('keeps the first placement, also when several are saved at the same time', async () => {
    const id = await imported(1)
    const names = ['a', 'b', 'c', 'd', 'e', 'f']
    const answers = await Promise.all(names.map((name) => savePlacement(id, placement(name))))
    const { own } = await getPlacement(id)
    expect(own).not.toBeNull()
    for (const answer of answers) expect(answer).toEqual(own)
    expect(await savePlacement(id, placement('later'))).toEqual(own)
  })

  /** What the route would never let in: the service stores what it is given */
  const storeBad = (id: string, bad: StoredPlacement) => savePlacement(id, bad)

  it('replaces a stored placement that is not valid by the next valid one', async () => {
    const id = await imported(1)
    await storeBad(id, placement('old', 1))
    expect(await getPlacement(id)).toEqual({ own: null, previous: null })
    expect(await savePlacement(id, placement('new'))).toEqual(placement('new'))
    expect((await getPlacement(id)).own).toEqual(placement('new'))
    // A valid one stays, whatever comes later
    expect(await savePlacement(id, placement('later'))).toEqual(placement('new'))
  })

  it('replaces a stored placement without the center', async () => {
    const id = await imported(1)
    await storeBad(id, { ...placement('bad'), districts: [['src', 0, 3, 20, 40]] })
    expect(await savePlacement(id, placement('good'))).toEqual(placement('good'))
  })

  it('does not fail on unreadable data, and replaces it', async () => {
    const id = await imported(1)
    await savePlacement(id, placement('first'))
    await runQuery('MATCH (p:Placement {repositoryId: $id}) SET p.data = $data', {
      id,
      data: '{"version":2,',
    })
    expect(await getPlacement(id)).toEqual({ own: null, previous: null })
    const next = await imported(2)
    expect((await getPlacement(next)).previous).toBeNull()
    expect(await savePlacement(id, placement('second'))).toEqual(placement('second'))
    expect((await getPlacement(id)).own).toEqual(placement('second'))
  })

  it('keeps one valid placement when several replace a bad one at the same time', async () => {
    const id = await imported(1)
    await storeBad(id, placement('old', 1))
    const names = ['a', 'b', 'c', 'd', 'e', 'f']
    const answers = await Promise.all(names.map((name) => savePlacement(id, placement(name))))
    const { own } = await getPlacement(id)
    expect(own).not.toBeNull()
    for (const answer of answers) expect(answer).toEqual(own)
  })

  it('still has it after the old codebase is deleted', async () => {
    const first = await imported(1)
    await savePlacement(first, placement('first'))
    await runQuery(
      'MATCH (c:Codebase)-[:PARSED_INTO]->(r:Repository {id: $first}) DETACH DELETE c, r',
      { first }
    )
    expect((await getPlacement(await imported(2))).previous).toEqual(placement('first'))
  })

  async function deleteImport(repositoryId: string) {
    await runQuery(
      'MATCH (c:Codebase)-[:PARSED_INTO]->(r:Repository {id: $repositoryId}) DETACH DELETE c, r',
      { repositoryId }
    )
  }
  const hasOwn = async (ids: string[]) =>
    Promise.all(ids.map(async (id) => (await getPlacement(id)).own !== null))

  it('keeps the placements of all imports that still exist', async () => {
    const other = await imported(1, { source: '/other' })
    await savePlacement(other, placement('other'))
    const ids: string[] = []
    for (let day = 1; day <= 7; day++) {
      const id = await imported(day)
      ids.push(id)
      await savePlacement(id, placement(`day ${day}`))
    }
    expect(await hasOwn(ids)).toEqual(Array(7).fill(true))
    expect((await getPlacement(other)).own).toEqual(placement('other'))
  })

  it('deletes those past the newest 5 whose import is gone, and only those', async () => {
    const ids: string[] = []
    for (let day = 1; day <= 4; day++) ids.push(await imported(day))
    for (const id of ids) await savePlacement(id, placement(id))
    // Imports 1 and 2 are deleted; 3 and 4 stay, and so does a placement of another source
    await deleteImport(ids[0] as string)
    await deleteImport(ids[1] as string)
    const other = await imported(1, { source: '/other' })
    await savePlacement(other, placement('other'))
    const rest: string[] = []
    for (let day = 5; day <= 8; day++) {
      const id = await imported(day)
      rest.push(id)
      await savePlacement(id, placement(id))
    }
    // Ranks 6 and up are days 3, 2, 1: day 3 still has its import, days 2 and 1 do not
    expect(await hasOwn([...ids, ...rest])).toEqual([
      false,
      false,
      true,
      true,
      true,
      true,
      true,
      true,
    ])
    expect((await getPlacement(other)).own).toEqual(placement('other'))
  })

  it('does not delete in another workspace or branch', async () => {
    const other = await workspace()
    const elsewhere = await imported(1, { inWorkspace: other })
    await savePlacement(elsewhere, placement('elsewhere'))
    const branch = await imported(1, { branch: 'dev' })
    await savePlacement(branch, placement('branch'))
    await deleteImport(elsewhere)
    await deleteImport(branch)
    for (let day = 2; day <= 8; day++) await savePlacement(await imported(day), placement('x'))
    const count = (id: string) =>
      runSingleQuery('MATCH (p:Placement {repositoryId: $id}) RETURN toFloat(count(p)) AS result', {
        id,
      })
    expect([await count(elsewhere), await count(branch)]).toEqual([1, 1])
  })

  it('is gone when the workspace is deleted', async () => {
    const other = await workspace()
    await savePlacement(await imported(1), placement('a'))
    const kept = await imported(1, { inWorkspace: other })
    await savePlacement(kept, placement('b'))
    expect(await deleteWorkspace(workspaceId, 'alice')).toBe(true)
    const count = 'MATCH (p:Placement {workspaceId: $id}) RETURN toFloat(count(p)) AS result'
    expect(await runSingleQuery(count, { id: workspaceId })).toBe(0)
    expect((await getPlacement(kept)).own).toEqual(placement('b'))
  })

  it('stores nothing for a repository without a codebase', async () => {
    const id = uuidv4()
    expect(await savePlacement(id, placement('a'))).toBeNull()
    expect(await getPlacement(id)).toEqual({ own: null, previous: null })
    const count = 'MATCH (p:Placement {repositoryId: $id}) RETURN toFloat(count(p)) AS result'
    expect(await runSingleQuery(count, { id })).toBe(0)
  })
})
