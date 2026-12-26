/**
 * Collaboration Store Tests
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { useCollaborationStore, getUserColor } from './store'

const store = () => useCollaborationStore.getState()

const at = (userId: string, x: number) => ({
  userId,
  position: { x, y: 2, z: 3 },
  target: { x: 0, y: 0, z: 0 },
  timestamp: 1,
})

describe('useCollaborationStore', () => {
  beforeEach(() => {
    store().reset()
  })

  it('starts out of any session', () => {
    expect(store().currentSession).toBeNull()
    expect(store().isConnected).toBe(false)
    expect(store().users).toEqual({})
  })

  it('joins a session, clearing an earlier error', () => {
    store().setConnectionError('old')
    store().joinSession('workspace-1')
    expect(store().currentSession?.id).toBe('workspace-1')
    expect(store().connectionError).toBeNull()
  })

  it('adds the local user once the identity is known', () => {
    store().joinSession('workspace-1')
    store().setIdentity('alice')
    expect(store().currentUserId).toBe('alice')
    expect(store().users['alice']?.username).toBe('alice')
    expect(store().currentSession?.userCount).toBe(1)
  })

  it('replaces the others with the server list but keeps the local user', () => {
    store().joinSession('workspace-1')
    store().setIdentity('alice')
    store().addUser({ userId: 'stale' })
    store().setMembers([{ userId: 'alice' }, { userId: 'bob' }])
    expect(Object.keys(store().users).sort()).toEqual(['alice', 'bob'])
    expect(store().currentSession?.userCount).toBe(2)
  })

  it('adds a user once and removes a user, never the local one', () => {
    store().joinSession('workspace-1')
    store().setIdentity('alice')
    store().addUser({ userId: 'bob' })
    store().addUser({ userId: 'bob' })
    expect(Object.keys(store().users)).toHaveLength(2)
    store().removeUser('bob')
    store().removeUser('alice')
    expect(Object.keys(store().users)).toEqual(['alice'])
  })

  it('applies a batch of positions to others and ignores the local user', () => {
    store().joinSession('workspace-1')
    store().setIdentity('alice')
    store().addUser({ userId: 'bob' })
    store().applyPositions([at('bob', 7), at('alice', 9)])
    expect(store().users['bob']?.position).toEqual({ x: 7, y: 2, z: 3 })
    expect(store().users['alice']?.position).toBeNull()
  })

  it('ignores the position of someone who is not in the session (no ghost after leaving)', () => {
    store().joinSession('workspace-1')
    store().setIdentity('alice')
    store().addUser({ userId: 'bob' })
    store().removeUser('bob')
    store().applyPositions([at('bob', 1), at('carol', 2)])
    expect(Object.keys(store().users)).toEqual(['alice'])
  })

  it('has no position for a member until one arrives', () => {
    store().joinSession('workspace-1')
    store().setIdentity('alice')
    store().addUser({ userId: 'bob' })
    expect(store().users['bob']?.position).toBeNull()
    store().applyPositions([at('bob', 7)])
    expect(store().users['bob']?.position).toEqual({ x: 7, y: 2, z: 3 })
  })

  it('keeps a known position when the server list is sent again', () => {
    store().joinSession('workspace-1')
    store().setIdentity('alice')
    store().addUser({ userId: 'bob' })
    store().applyPositions([at('bob', 7)])
    store().setMembers([{ userId: 'bob' }])
    expect(store().users['bob']?.position).toEqual({ x: 7, y: 2, z: 3 })
  })

  it('accepts joining in any order: position batch first is ignored, member first then position shows', () => {
    store().joinSession('workspace-1')
    store().setIdentity('alice')
    store().applyPositions([at('bob', 1)])
    expect(store().users['bob']).toBeUndefined()
    store().addUser({ userId: 'bob' })
    store().applyPositions([at('bob', 1)])
    expect(store().users['bob']?.position).toEqual({ x: 1, y: 2, z: 3 })
  })

  it('drops the others when the connection is lost', () => {
    store().joinSession('workspace-1')
    store().setIdentity('alice')
    store().addUser({ userId: 'bob' })
    store().clearOthers()
    expect(Object.keys(store().users)).toEqual(['alice'])
  })

  it('keeps the reason when leaving after an error', () => {
    store().joinSession('workspace-1')
    store().leaveSession()
    expect(store().currentSession).toBeNull()
    store().joinSession('workspace-1')
    store().setConnectionError('You do not have access to this workspace')
    store().leaveSession()
    expect(store().connectionError).toBe('You do not have access to this workspace')
  })

  it('tracks connection state', () => {
    store().setConnectionError('boom')
    expect(store().connectionError).toBe('boom')
    store().setConnected(true)
    expect(store().isConnected).toBe(true)
    expect(store().connectionError).toBeNull()
  })

  it('gives a user the same colour every time', () => {
    expect(getUserColor('bob')).toBe(getUserColor('bob'))
    expect(getUserColor('bob')).toMatch(/^#[0-9a-f]{6}$/)
  })
})
