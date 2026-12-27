import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../database/query-utils', () => ({ runQuery: vi.fn() }))
vi.mock('../cache/cache-utils', () => ({
  get: vi.fn(),
  set: vi.fn().mockResolvedValue(undefined),
  invalidate: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('./graph-storage', () => ({ storeGraph: vi.fn(), deleteRepositoryGraph: vi.fn() }))
vi.mock('./parse-runner', () => ({
  runParseInChild: vi.fn(),
  ParseTimeoutError: class extends Error {},
}))

import * as cache from '../cache/cache-utils'
import { runQuery } from '../database/query-utils'
import { deleteRepositoryGraph } from './graph-storage'
import {
  deleteCodebase,
  getCodebaseById,
  listWorkspaceCodebases,
  retryCodebaseImport,
} from './codebase-service'
import { NotFoundError } from '../errors'

const ofWorkspaceA = {
  id: 'cb-1',
  workspaceId: 'ws-A',
  source: '/a',
  type: 'local',
  status: 'completed',
  repositoryId: 'repo-A',
  importedAt: 'x',
  updatedAt: 'x',
}

describe('a warm codebase cache must not skip the workspace check', () => {
  beforeEach(() => {
    vi.mocked(cache.get).mockReset().mockResolvedValue(ofWorkspaceA)
    vi.mocked(runQuery).mockReset().mockResolvedValue([])
    vi.mocked(deleteRepositoryGraph).mockReset()
  })

  it('serves the codebase to its own workspace from the cache', async () => {
    await expect(getCodebaseById('ws-A', 'cb-1')).resolves.toMatchObject({ id: 'cb-1' })
    expect(runQuery).not.toHaveBeenCalled()
  })

  it('refuses a read from another workspace', async () => {
    await expect(getCodebaseById('ws-B', 'cb-1')).rejects.toBeInstanceOf(NotFoundError)
  })

  it('refuses a delete from another workspace and deletes nothing', async () => {
    await expect(deleteCodebase('ws-B', 'cb-1')).rejects.toBeInstanceOf(NotFoundError)
    expect(deleteRepositoryGraph).not.toHaveBeenCalled()
    expect(runQuery).not.toHaveBeenCalled()
  })

  it('refuses a retry from another workspace', async () => {
    await expect(retryCodebaseImport('ws-B', 'cb-1')).rejects.toBeInstanceOf(NotFoundError)
  })
})

/**
 * A read that overlaps the last write of an import would put "processing" back after the write
 * has cleared the cache, and everybody would see it until the entry expires.
 */
describe('only a finished import is cached', () => {
  const row = (status: string, id = 'cb-1') => ({ ...ofWorkspaceA, id, status })

  beforeEach(() => {
    vi.mocked(cache.get).mockReset().mockResolvedValue(null)
    vi.mocked(cache.set).mockClear()
    vi.mocked(runQuery).mockReset()
  })

  it.each(['pending', 'processing'])('does not cache a codebase that is %s', async (status) => {
    vi.mocked(runQuery).mockResolvedValue([row(status)])
    await expect(getCodebaseById('ws-A', 'cb-1')).resolves.toMatchObject({ status })
    expect(cache.set).not.toHaveBeenCalled()
  })

  it.each(['pending', 'processing'])(
    'does not cache a list with one that is %s',
    async (status) => {
      vi.mocked(runQuery).mockResolvedValue([row('completed'), row(status, 'cb-2')])
      await expect(listWorkspaceCodebases('ws-A')).resolves.toHaveLength(2)
      expect(cache.set).not.toHaveBeenCalled()
    }
  )

  it.each(['completed', 'failed'])('caches a codebase and a list that are %s', async (status) => {
    vi.mocked(runQuery).mockResolvedValue([row(status)])
    await getCodebaseById('ws-A', 'cb-1')
    await listWorkspaceCodebases('ws-A')
    expect(cache.set).toHaveBeenCalledTimes(2)
  })
})
