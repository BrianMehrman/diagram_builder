/**
 * CollaborationAvatars
 *
 * Draws the other people in the session inside the 3D scene. It reads only the collaboration
 * store, so a teammate moving re-renders these avatars and nothing else in the city.
 */

import { memo } from 'react'
import { useCollaborationStore, type PositionedUser, type User } from './store'
import SpatialAvatar from './SpatialAvatar'

const MemoAvatar = memo(SpatialAvatar)

/** A new member is not drawn at the origin while we wait for their first position */
function hasPosition(user: User): boolean {
  return user.position !== null
}

export function CollaborationAvatars() {
  const users = useCollaborationStore((state) => state.users)
  const currentUserId = useCollaborationStore((state) => state.currentUserId)

  return (
    <>
      {Object.values(users)
        .filter((user): user is PositionedUser => user.id !== currentUserId && hasPosition(user))
        .map((user) => (
          <MemoAvatar key={user.id} user={user} />
        ))}
    </>
  )
}

export default CollaborationAvatars
