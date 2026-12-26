/**
 * CollaborationAvatars
 *
 * Draws the other people in the session inside the 3D scene. It reads only the collaboration
 * store, so a teammate moving re-renders these avatars and nothing else in the city.
 */

import { memo } from 'react'
import { useCollaborationStore } from './store'
import SpatialAvatar from './SpatialAvatar'

const MemoAvatar = memo(SpatialAvatar)

export function CollaborationAvatars() {
  const users = useCollaborationStore((state) => state.users)
  const currentUserId = useCollaborationStore((state) => state.currentUserId)

  return (
    <>
      {Object.values(users)
        .filter((user) => user.id !== currentUserId)
        .map((user) => (
          <MemoAvatar key={user.id} user={user} />
        ))}
    </>
  )
}

export default CollaborationAvatars
