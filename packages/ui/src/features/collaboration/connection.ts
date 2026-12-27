/**
 * The collaboration socket
 *
 * The only place the UI opens a Socket.IO connection. It speaks the server's MessagePack
 * format and the event types shared through `@diagram-builder/core`.
 */

import { io, type Socket } from 'socket.io-client'
import msgpackParser from 'socket.io-msgpack-parser'
import type { ClientToServerEvents, ServerToClientEvents } from '@diagram-builder/core'

export type CollaborationSocket = Socket<ServerToClientEvents, ClientToServerEvents>

/**
 * Where the server is: `VITE_WS_URL` when set, otherwise the page's own origin. The Vite dev
 * server and the nginx image both proxy `/socket.io` to the API, so the origin works in every
 * deployment without a hard-coded address.
 */
export function getCollaborationUrl(): string | undefined {
  const configured = import.meta.env.VITE_WS_URL
  return configured ? configured : undefined
}

export function connectCollaboration(token: string): CollaborationSocket {
  const options = {
    auth: { token },
    parser: msgpackParser,
    transports: ['websocket'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
  }
  const url = getCollaborationUrl()
  return url ? io(url, options) : io(options)
}
