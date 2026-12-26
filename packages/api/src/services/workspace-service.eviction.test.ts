import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../database/query-utils', () => ({ runQuery: vi.fn() }))
vi.mock('../cache/cache-utils', () => ({
  get: vi.fn().mockResolvedValue(null),
  set: vi.fn().mockResolvedValue(undefined),
  invalidate: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('../websocket/eviction', () => ({
  evictWorkspaceMember: vi.fn(),
  evictWorkspace: vi.fn(),
}))

import { runQuery } from '../database/query-utils'
import { evictWorkspace, evictWorkspaceMember } from '../websocket/eviction'
import { deleteWorkspace, removeWorkspaceMember } from './workspace-service'

const row = {
  id: 'ws-1',
  name: 'w',
  description: null,
  ownerId: 'owner',
  repositories: '[]',
  members: JSON.stringify([
    { userId: 'owner', role: 'owner', joinedAt: 'x' },
    { userId: 'guest', role: 'viewer', joinedAt: 'x' },
  ]),
  settings: '{}',
  sessionState: '{}',
  createdAt: 'x',
  updatedAt: 'x',
  lastAccessedAt: null,
}

describe('ending access ends sessions', () => {
  beforeEach(() => {
    vi.mocked(runQuery).mockReset().mockResolvedValue([row])
    vi.mocked(evictWorkspace).mockReset()
    vi.mocked(evictWorkspaceMember).mockReset()
  })

  it('removing a member evicts their sockets', async () => {
    await removeWorkspaceMember('ws-1', 'guest', 'owner')
    expect(evictWorkspaceMember).toHaveBeenCalledWith('ws-1', 'guest')
  })

  it('does not evict when the removal is refused', async () => {
    await expect(removeWorkspaceMember('ws-1', 'owner', 'owner')).rejects.toThrow()
    expect(evictWorkspaceMember).not.toHaveBeenCalled()
  })

  it('deleting a workspace evicts every socket', async () => {
    await deleteWorkspace('ws-1', 'owner')
    expect(evictWorkspace).toHaveBeenCalledWith('ws-1')
  })
})
