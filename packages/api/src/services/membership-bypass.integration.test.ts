/**
 * Runs against a real Neo4j. A user must not be able to reach another user's repository by
 * writing its id into their own workspace, and ids from one workspace or repository must not
 * work through another.
 * Skipped unless NEO4J_INTEGRATION=1.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createServer, type Server } from 'node:http'
import request from 'supertest'
import { io as ioClient } from 'socket.io-client'
import msgpackParser from 'socket.io-msgpack-parser'
import { v4 as uuidv4 } from 'uuid'
import type { IVMGraph } from '@diagram-builder/core'

vi.mock('../cache/cache-utils', () => ({
  get: vi.fn().mockResolvedValue(null),
  set: vi.fn().mockResolvedValue(undefined),
  invalidate: vi.fn().mockResolvedValue(undefined),
  invalidatePattern: vi.fn().mockResolvedValue(undefined),
}))

import api from '../index'
import { generateToken } from '../auth/jwt'
import { initializeDatabase } from '../database/init-db'
import { closeDriver } from '../database/neo4j-config'
import { runQuery } from '../database/query-utils'
import { createWebSocketServer } from '../websocket/server'
import { startTestServer } from '../test-utils/test-server'
import { storeGraph } from './graph-storage'

const position = { x: 0, y: 0, z: 0 }
function graphWith(nodeId: string): IVMGraph {
  return {
    nodes: [
      {
        id: nodeId,
        type: 'file',
        position,
        lod: 1,
        metadata: { label: nodeId, path: `/${nodeId}` },
      },
    ],
    edges: [],
    metadata: {
      name: 'it',
      schemaVersion: '1.0.0',
      generatedAt: new Date().toISOString(),
      rootPath: '/it',
      stats: {
        totalNodes: 1,
        totalEdges: 0,
        nodesByType: {} as IVMGraph['metadata']['stats']['nodesByType'],
        edgesByType: {} as IVMGraph['metadata']['stats']['edgesByType'],
      },
      languages: [],
    },
    bounds: { min: position, max: position },
  }
}

describe.skipIf(process.env.NEO4J_INTEGRATION !== '1')('membership bypass (real Neo4j)', () => {
  const ids: string[] = []
  const id = (): string => {
    const value = uuidv4()
    ids.push(value)
    return value
  }
  let server: Server
  let wsServer: Server
  let wsPort: number
  const tokenA = generateToken('user-a')
  const tokenB = generateToken('user-b')
  const bearer = (token: string): [string, string] => ['Authorization', `Bearer ${token}`]

  beforeAll(async () => {
    await initializeDatabase()
    server = await startTestServer(api)
    wsServer = createServer()
    createWebSocketServer(wsServer)
    await new Promise<void>((resolve) => wsServer.listen(0, '127.0.0.1', resolve))
    wsPort = (wsServer.address() as { port: number }).port
  })
  afterEach(async () => {
    await runQuery('MATCH (n) WHERE n.id IN $ids OR n.workspaceId IN $ids DETACH DELETE n', {
      ids: ids.splice(0),
    })
  })
  afterAll(async () => {
    server.close()
    wsServer.close()
    await closeDriver()
  })

  async function setup() {
    const wsA = id()
    const wsB = id()
    const repoA = id()
    const repoB = id()
    const cbA = id()
    await runQuery(
      `CREATE (a:Workspace {id: $wsA, members: $membersA, repositories: '[]'})
       CREATE (b:Workspace {id: $wsB, members: $membersB, repositories: '[]'})
       CREATE (a)-[:CONTAINS]->(c:Codebase {id: $cbA, workspaceId: $wsA, status: 'completed', type: 'local', source: '/x'})
       CREATE (c)-[:PARSED_INTO]->(:Repository {id: $repoA, name: 'a', rootPath: '/a'})
       CREATE (:Repository {id: $repoB, name: 'b', rootPath: '/b'})`,
      {
        wsA,
        wsB,
        repoA,
        repoB,
        cbA,
        membersA: JSON.stringify([{ userId: 'user-a', role: 'owner', joinedAt: 'now' }]),
        membersB: JSON.stringify([{ userId: 'user-b', role: 'owner', joinedAt: 'now' }]),
      }
    )
    await storeGraph(repoA, graphWith('node-in-a'))
    await storeGraph(repoB, graphWith('node-in-b'))
    return { wsA, wsB, repoA, repoB, cbA }
  }

  it('user B claims A`s repository in their own workspace and is still refused everywhere', async () => {
    const { wsB, repoA } = await setup()

    // Claim it on create and on update
    const claimed = await request(server)
      .post('/api/workspaces')
      .set(...bearer(tokenB))
      .send({ name: 'mine', repositories: [repoA] })
      .expect(201)
    ids.push((claimed.body as { id: string }).id)
    await request(server)
      .put(`/api/workspaces/${wsB}`)
      .set(...bearer(tokenB))
      .send({ name: 'b', repositories: [repoA] })
      .expect(200)

    // The owner can read it; B cannot
    await request(server)
      .get(`/api/graph/${repoA}`)
      .set(...bearer(tokenA))
      .expect(200)
    await request(server)
      .get(`/api/graph/${repoA}`)
      .set(...bearer(tokenB))
      .expect(403)
    await request(server)
      .get(`/api/graph/${repoA}/node/node-in-a`)
      .set(...bearer(tokenB))
      .expect(403)
    await request(server)
      .get(`/api/graph/${repoA}/parse-result`)
      .set(...bearer(tokenB))
      .expect(403)
    await request(server)
      .post('/api/export/plantuml')
      .set(...bearer(tokenB))
      .send({ repoId: repoA })
      .expect(403)
    await request(server)
      .get(`/api/viewpoints/repository/${repoA}`)
      .set(...bearer(tokenB))
      .expect(403)
    await request(server)
      .post('/api/viewpoints')
      .set(...bearer(tokenB))
      .send({
        repositoryId: repoA,
        name: 'v',
        camera: { position, target: position },
      })
      .expect(403)

    // WebSocket: B is a member of wsB, but may not join with A's repository
    const outcome = await new Promise<string>((resolve) => {
      const socket = ioClient(`http://127.0.0.1:${wsPort}`, {
        parser: msgpackParser,
        auth: { token: tokenB },
      })
      socket.on('connect', () =>
        socket.emit('session.join', { workspaceId: wsB, repositoryId: repoA })
      )
      socket.on('session.joined', () => resolve('joined'))
      socket.on('error', (e: { code?: string }) => resolve(e.code ?? 'error'))
      setTimeout(() => resolve('timeout'), 4000)
    }).then((value) => value)
    expect(outcome).toBe('FORBIDDEN')
  })

  it('a codebase id from another workspace is refused through the path workspace', async () => {
    const { wsB, cbA } = await setup()
    for (const call of [
      () => request(server).get(`/api/workspaces/${wsB}/codebases/${cbA}`),
      () => request(server).delete(`/api/workspaces/${wsB}/codebases/${cbA}`),
      () => request(server).patch(`/api/workspaces/${wsB}/codebases/${cbA}/retry`),
    ]) {
      const res = await call().set(...bearer(tokenB))
      expect([403, 404]).toContain(res.status)
    }
    // and it still exists
    const rows = await runQuery<{ n: number }>(
      'MATCH (c:Codebase {id: $cbA}) RETURN count(c) AS n',
      { cbA }
    )
    expect(Number(rows[0]?.n)).toBe(1)
  })

  it('a node id from repository B is not found through repository A`s routes', async () => {
    const { repoA } = await setup()
    await request(server)
      .get(`/api/graph/${repoA}/node/node-in-b`)
      .set(...bearer(tokenA))
      .expect(404)
    const deps = await request(server)
      .get(`/api/graph/${repoA}/dependencies/node-in-b`)
      .set(...bearer(tokenA))
    expect(deps.body.count ?? 0).toBe(0)
    const graph = await request(server)
      .get(`/api/graph/${repoA}`)
      .set(...bearer(tokenA))
      .expect(200)
    expect(JSON.stringify(graph.body)).not.toContain('node-in-b')
  })

  it('a viewpoint is closed by id to people outside its workspace, even when public', async () => {
    const { wsA, repoA } = await setup()
    const created = await request(server)
      .post('/api/viewpoints')
      .set(...bearer(tokenA))
      .send({ repositoryId: repoA, name: 'v', camera: { position, target: position } })
      .expect(201)
    const viewpointId = (created.body as { id: string }).id
    ids.push(viewpointId)
    const path = `/api/viewpoints/${viewpointId}`
    const shared = await request(server)
      .post(`${path}/share`)
      .set(...bearer(tokenA))
      .expect(200)

    await request(server)
      .get(path)
      .set(...bearer(tokenA))
      .expect(200)
    await request(server)
      .get(path)
      .set(...bearer(tokenB))
      .expect(403)

    // Its creator loses it on leaving the workspace; the share link is meant for anyone
    await runQuery("MATCH (w:Workspace {id: $wsA}) SET w.members = '[]'", { wsA })
    await request(server)
      .get(path)
      .set(...bearer(tokenA))
      .expect(403)
    await request(server)
      .delete(path)
      .set(...bearer(tokenA))
      .expect(403)
    const { shareToken } = shared.body as { shareToken: string }
    await request(server).get(`/api/viewpoints/share/${shareToken}`).expect(200)
  })
})
