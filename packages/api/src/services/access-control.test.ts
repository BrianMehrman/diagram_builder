import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  assertRepositoryAccess,
  assertRepositoryRole,
  assertWorkspaceMember,
} from './access-control'
import * as queryUtils from '../database/query-utils'
import { ForbiddenError, NotFoundError } from '../errors'

vi.mock('../database/query-utils')

const members = (...ids: string[]): string =>
  JSON.stringify(ids.map((userId) => ({ userId, role: 'viewer', joinedAt: 'now' })))

describe('assertWorkspaceMember', () => {
  beforeEach(() => vi.clearAllMocks())

  it('allows a member', async () => {
    vi.mocked(queryUtils.runQuery).mockResolvedValue([{ members: members('alice', 'bob') }])
    await expect(assertWorkspaceMember('w1', 'bob')).resolves.toBeUndefined()
  })

  it('denies a user who is not a member with 403', async () => {
    vi.mocked(queryUtils.runQuery).mockResolvedValue([{ members: members('alice') }])
    await expect(assertWorkspaceMember('w1', 'mallory')).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('reports a missing workspace as not found', async () => {
    vi.mocked(queryUtils.runQuery).mockResolvedValue([])
    await expect(assertWorkspaceMember('nope', 'alice')).rejects.toBeInstanceOf(NotFoundError)
  })

  it('denies when the member list is missing or unreadable', async () => {
    vi.mocked(queryUtils.runQuery).mockResolvedValue([{ members: null }])
    await expect(assertWorkspaceMember('w1', 'alice')).rejects.toBeInstanceOf(ForbiddenError)
    vi.mocked(queryUtils.runQuery).mockResolvedValue([{ members: '{not json' }])
    await expect(assertWorkspaceMember('w1', 'alice')).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('denies a request that has no user', async () => {
    await expect(assertWorkspaceMember('w1', undefined)).rejects.toBeInstanceOf(ForbiddenError)
    expect(queryUtils.runQuery).not.toHaveBeenCalled()
  })
})

describe('assertRepositoryAccess', () => {
  beforeEach(() => vi.clearAllMocks())

  it('allows a member of any workspace that owns the repository', async () => {
    vi.mocked(queryUtils.runQuery).mockResolvedValue([
      { members: members('alice') },
      { members: members('bob') },
    ])
    await expect(assertRepositoryAccess('repo-1', 'bob')).resolves.toBeUndefined()
  })

  it('denies a user who belongs to none of the owning workspaces with 403', async () => {
    vi.mocked(queryUtils.runQuery).mockResolvedValue([{ members: members('alice') }])
    await expect(assertRepositoryAccess('repo-1', 'mallory')).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('denies a repository that no workspace owns', async () => {
    vi.mocked(queryUtils.runQuery).mockResolvedValue([])
    await expect(assertRepositoryAccess('orphan', 'alice')).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('asks for workspaces through their codebases and HAS_REPOSITORY, never the writable list', async () => {
    vi.mocked(queryUtils.runQuery).mockResolvedValue([{ members: members('alice') }])
    await assertRepositoryAccess('repo-1', 'alice')
    const [cypher, params] = vi.mocked(queryUtils.runQuery).mock.calls[0] as [
      string,
      Record<string, unknown>,
    ]
    expect(cypher).toContain('PARSED_INTO')
    expect(cypher).toContain('HAS_REPOSITORY')
    expect(cypher).not.toContain('w.repositories')
    expect(params).toEqual({ repositoryId: 'repo-1' })
  })

  it('denies a request that has no user', async () => {
    await expect(assertRepositoryAccess('repo-1', undefined)).rejects.toBeInstanceOf(ForbiddenError)
  })
})

describe('assertRepositoryRole', () => {
  beforeEach(() => vi.clearAllMocks())
  const EDITORS = ['owner', 'admin', 'editor'] as const
  const workspace = (userId: string, role: string) => ({
    members: JSON.stringify([{ userId, role, joinedAt: 'now' }]),
  })
  const check = (userId: string | undefined, roles = EDITORS) =>
    assertRepositoryRole('repo-1', userId, roles)

  it.each(['owner', 'admin', 'editor'])('allows %s', async (role) => {
    vi.mocked(queryUtils.runQuery).mockResolvedValue([workspace('alice', role)])
    await expect(check('alice')).resolves.toBeUndefined()
  })

  it('denies a viewer with 403', async () => {
    vi.mocked(queryUtils.runQuery).mockResolvedValue([workspace('alice', 'viewer')])
    await expect(check('alice')).rejects.toBeInstanceOf(ForbiddenError)
  })

  it.each([undefined, 'superuser', ''])('denies the role %j', async (role) => {
    const member = JSON.stringify([{ userId: 'alice', role, joinedAt: 'now' }])
    vi.mocked(queryUtils.runQuery).mockResolvedValue([{ members: member }])
    await expect(check('alice')).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('allows when any of several workspaces gives a sufficient role', async () => {
    vi.mocked(queryUtils.runQuery).mockResolvedValue([
      workspace('alice', 'viewer'),
      workspace('alice', 'editor'),
    ])
    await expect(check('alice')).resolves.toBeUndefined()
  })

  it('does not take the role of another member or another user', async () => {
    vi.mocked(queryUtils.runQuery).mockResolvedValue([
      {
        members: JSON.stringify([
          { userId: 'bob', role: 'owner', joinedAt: 'now' },
          { userId: 'alice', role: 'viewer', joinedAt: 'now' },
        ]),
      },
    ])
    await expect(check('alice')).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('gives a non-member the same 403 as assertRepositoryAccess', async () => {
    vi.mocked(queryUtils.runQuery).mockResolvedValue([workspace('alice', 'owner')])
    const expected = await assertRepositoryAccess('repo-1', 'mallory').catch((e: unknown) => e)
    const actual = await check('mallory').catch((e: unknown) => e)
    expect(actual).toBeInstanceOf(ForbiddenError)
    expect(actual).toMatchObject({
      status: 403,
      message: (expected as Error).message,
      detail: (expected as ForbiddenError).detail,
    })
  })

  it('denies a repository nobody owns, and a request without a user', async () => {
    vi.mocked(queryUtils.runQuery).mockResolvedValue([])
    await expect(check('alice')).rejects.toBeInstanceOf(ForbiddenError)
    await expect(check(undefined)).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('asks the database once', async () => {
    vi.mocked(queryUtils.runQuery).mockResolvedValue([workspace('alice', 'editor')])
    await check('alice')
    expect(queryUtils.runQuery).toHaveBeenCalledTimes(1)
  })
})
