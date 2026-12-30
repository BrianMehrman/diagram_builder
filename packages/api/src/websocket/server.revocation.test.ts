/**
 * A socket's right to be in a session ends when its user is removed from the workspace,
 * the workspace is deleted, or its token expires. Nothing here asks the database: the
 * server already knows which sockets are in which session.
 */
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest'
import { createServer, type Server as HTTPServer } from 'http'
import { io as ioClient, type Socket } from 'socket.io-client'
import msgpackParser from 'socket.io-msgpack-parser'
import jwt from 'jsonwebtoken'
import type { ServerToClientEvents, ClientToServerEvents } from '@diagram-builder/core'
import { createWebSocketServer, shutdownWebSocketServer } from './server'
import { evictWorkspace, evictWorkspaceMember } from './eviction'
import { generateToken } from '../auth/jwt'

vi.mock('../services/access-control', () => ({
  assertWorkspaceMember: vi.fn(async () => undefined),
  assertRepositoryAccess: vi.fn(async () => undefined),
}))

type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>

const SECRET = 'test-secret-key-at-least-32-characters-long-for-testing'
let httpServer: HTTPServer
let port: number
const open: TestSocket[] = []

async function connect(token: string): Promise<TestSocket> {
  const socket = ioClient(`http://127.0.0.1:${port}`, {
    parser: msgpackParser,
    auth: { token },
    reconnection: false,
  }) as TestSocket
  open.push(socket)
  await new Promise<void>((resolve, reject) => {
    socket.on('connect', () => resolve())
    socket.on('connect_error', reject)
  })
  return socket
}

const join = (socket: TestSocket, workspaceId: string) =>
  new Promise<void>((resolve) => {
    socket.once('session.joined', () => resolve())
    socket.emit('session.join', { workspaceId })
  })

const settle = () => new Promise((resolve) => setTimeout(resolve, 200))

beforeAll(async () => {
  process.env.JWT_SECRET = SECRET
  httpServer = createServer()
  createWebSocketServer(httpServer)
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve))
  const address = httpServer.address()
  if (address && typeof address === 'object') port = address.port
})

afterAll(async () => {
  shutdownWebSocketServer()
  await new Promise<void>((resolve) => httpServer.close(() => resolve()))
})

afterEach(() => {
  for (const socket of open.splice(0)) socket.disconnect()
})

describe('removing a member', () => {
  it('takes their sockets out of the session at once', async () => {
    const stay = await connect(generateToken('stay'))
    const removed = await connect(generateToken('removed'))
    await join(stay, 'ws-1')
    await join(removed, 'ws-1')

    const errors: Array<string | undefined> = []
    removed.on('error', (e) => errors.push(e.code))
    const heardByRemoved: string[] = []
    removed.on('viewpoint.created', (d) => heardByRemoved.push(d.viewpointId))
    const heardByStay: string[] = []
    stay.on('viewpoint.created', (d) => heardByStay.push(d.viewpointId))
    const left: string[] = []
    stay.on('session.userLeft', (d) => left.push(d.userId))

    evictWorkspaceMember('ws-1', 'removed')
    await vi.waitFor(() => expect(left).toEqual(['removed']))

    stay.emit('viewpoint.created', { viewpointId: 'v-1', name: 'n' })
    removed.emit('viewpoint.created', { viewpointId: 'v-2', name: 'n' })
    await settle()

    expect(errors).toContain('ACCESS_REVOKED')
    expect(heardByRemoved).toEqual([])
    expect(heardByStay).toEqual([])
  })

  it('leaves the same user in another workspace alone', async () => {
    const other = await connect(generateToken('removed'))
    const mate = await connect(generateToken('mate'))
    await join(other, 'ws-2')
    await join(mate, 'ws-2')
    const heard: string[] = []
    mate.on('viewpoint.created', (d) => heard.push(d.viewpointId))

    evictWorkspaceMember('ws-1', 'removed')
    await settle()
    other.emit('viewpoint.created', { viewpointId: 'v-3', name: 'n' })

    await vi.waitFor(() => expect(heard).toEqual(['v-3']))
  })
})

describe('deleting a workspace', () => {
  it('takes every socket out of its sessions, repository sessions included', async () => {
    const a = await connect(generateToken('a'))
    const b = await connect(generateToken('b'))
    await join(a, 'ws-9')
    await new Promise<void>((resolve) => {
      b.once('session.joined', () => resolve())
      b.emit('session.join', { workspaceId: 'ws-9', repositoryId: 'repo-1' })
    })
    const revoked: string[] = []
    a.on('error', (e) => revoked.push(`a:${e.code}`))
    b.on('error', (e) => revoked.push(`b:${e.code}`))

    evictWorkspace('ws-9')

    await vi.waitFor(() => expect(revoked.sort()).toEqual(['a:ACCESS_REVOKED', 'b:ACCESS_REVOKED']))
  })
})

describe('token expiry', () => {
  it('closes the socket when its token expires', async () => {
    // Tokens count in whole seconds: one of 1 second can end before the socket is connected
    const token = jwt.sign({ userId: 'short' }, SECRET, { expiresIn: 2 })
    const socket = await connect(token)
    const reasons: string[] = []
    socket.on('disconnect', (reason) => reasons.push(reason))

    await vi.waitFor(() => expect(reasons).toEqual(['io server disconnect']), { timeout: 8000 })
  }, 10_000)
})

describe('payload checks', () => {
  async function pair(workspaceId: string) {
    const sender = await connect(generateToken('sender'))
    const listener = await connect(generateToken('listener'))
    await join(sender, workspaceId)
    await join(listener, workspaceId)
    return { sender, listener }
  }

  it('does not relay a viewpoint event from a socket that is in no session', async () => {
    const { listener } = await pair('ws-p')
    const outsider = await connect(generateToken('outsider'))
    const heard: string[] = []
    listener.on('viewpoint.created', (d) => heard.push(d.viewpointId))

    outsider.emit('viewpoint.created', { viewpointId: 'v-x', name: 'n' })
    await settle()

    expect(heard).toEqual([])
  })

  it('refuses oversized or malformed viewpoint events', async () => {
    const { sender, listener } = await pair('ws-q')
    const heard: string[] = []
    listener.on('viewpoint.created', (d) => heard.push(d.viewpointId))
    listener.on('viewpoint.updated', (d) => heard.push(d.viewpointId))
    const codes: Array<string | undefined> = []
    sender.on('error', (e) => codes.push(e.code))

    sender.emit('viewpoint.created', { viewpointId: 'v', name: 'x'.repeat(5000) })
    sender.emit('viewpoint.created', { viewpointId: 'v'.repeat(500), name: 'n' })
    sender.emit('viewpoint.updated', { viewpointId: 42 as unknown as string })
    sender.emit('viewpoint.created', { viewpointId: 'ok', name: 'fine' })
    await settle()

    expect(heard).toEqual(['ok'])
    expect(codes.filter((c) => c === 'INVALID_PAYLOAD')).toHaveLength(3)
  })

  it('refuses positions that are not finite numbers', async () => {
    const { sender, listener } = await pair('ws-r')
    const seen: number[] = []
    listener.on('positions.sync', (d) => seen.push(...d.positions.map((p) => p.position.x)))
    const codes: Array<string | undefined> = []
    sender.on('error', (e) => codes.push(e.code))

    sender.emit('position.update', {
      position: { x: Infinity, y: 0, z: 0 },
      target: { x: 0, y: 0, z: 0 },
    })
    sender.emit('position.update', {
      position: { x: 'a' as unknown as number, y: 0, z: 0 },
      target: { x: 0, y: 0, z: 0 },
    })
    await settle()
    listener.emit('positions.request')
    await settle()

    expect(seen).toEqual([])
    expect(codes.filter((c) => c === 'INVALID_PAYLOAD')).toHaveLength(2)
  })

  it('refuses a join that names no workspace', async () => {
    const socket = await connect(generateToken('j'))
    const codes: Array<string | undefined> = []
    socket.on('error', (e) => codes.push(e.code))
    socket.emit('session.join', { workspaceId: 42 as unknown as string })
    await vi.waitFor(() => expect(codes).toEqual(['INVALID_PAYLOAD']))
  })
})
