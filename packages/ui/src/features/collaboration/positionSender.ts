/**
 * Sends the local camera to the session at a limited rate
 *
 * Listens to the canvas store directly, not through React, so a moving camera costs no
 * component re-render. At most one message goes out per interval, and the last position of
 * a burst is always sent.
 */

import { useCanvasStore } from '../canvas/store'
import type { CollaborationSocket } from './connection'

export const POSITION_INTERVAL_MS = 100

export function startPositionSender(socket: CollaborationSocket): () => void {
  let lastSent = 0
  let timer: ReturnType<typeof setTimeout> | null = null

  const send = () => {
    timer = null
    lastSent = Date.now()
    const { position, target } = useCanvasStore.getState().camera
    socket.emit('position.update', {
      position: { x: position.x, y: position.y, z: position.z },
      target: { x: target.x, y: target.y, z: target.z },
    })
  }

  const unsubscribe = useCanvasStore.subscribe((state, previous) => {
    const { position, target } = state.camera
    if (position === previous.camera.position && target === previous.camera.target) return
    if (timer) return
    const wait = Math.max(0, POSITION_INTERVAL_MS - (Date.now() - lastSent))
    timer = setTimeout(send, wait)
  })

  send() // others learn where we are as soon as we join

  return () => {
    unsubscribe()
    if (timer) clearTimeout(timer)
  }
}
