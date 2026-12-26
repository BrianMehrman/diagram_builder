import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, act } from '@testing-library/react'
import { useCollaborationStore } from './store'

const rendered: string[] = []
vi.mock('./SpatialAvatar', () => ({
  default: ({ user }: { user: { id: string } }) => {
    rendered.push(user.id)
    return null
  },
}))

const { CollaborationAvatars } = await import('./CollaborationAvatars')

describe('CollaborationAvatars', () => {
  beforeEach(() => {
    rendered.length = 0
    useCollaborationStore.getState().reset()
    useCollaborationStore.getState().joinSession('workspace-1')
    useCollaborationStore.getState().setIdentity('alice')
    useCollaborationStore.getState().addUser({ userId: 'bob' })
    useCollaborationStore.getState().addUser({ userId: 'carol' })
  })

  const at = (userId: string) => ({
    userId,
    position: { x: 1, y: 1, z: 1 },
    target: { x: 0, y: 0, z: 0 },
    timestamp: 1,
  })

  it('draws everyone but the local user, once their position is known', () => {
    useCollaborationStore.getState().applyPositions([at('bob'), at('carol')])
    render(<CollaborationAvatars />)
    expect(rendered.sort()).toEqual(['bob', 'carol'])
  })

  it('does not draw a member whose position has not arrived', () => {
    useCollaborationStore.getState().applyPositions([at('bob')])
    render(<CollaborationAvatars />)
    expect(rendered).toEqual(['bob'])
  })

  it('re-renders only the avatar of the user who moved', () => {
    render(<CollaborationAvatars />)
    rendered.length = 0
    act(() =>
      useCollaborationStore.getState().applyPositions([
        {
          userId: 'bob',
          position: { x: 1, y: 1, z: 1 },
          target: { x: 0, y: 0, z: 0 },
          timestamp: 1,
        },
      ])
    )
    expect(rendered).toEqual(['bob'])
  })
})
