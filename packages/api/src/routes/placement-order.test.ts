/**
 * Who may send a big body to the placement route, and in which order the checks come:
 * rate limit, sign-in, then the 1 MB parser. Through the real app, with real role checks.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Server } from 'node:http'
import request from 'supertest'

vi.mock('../database/query-utils')
vi.mock('../services/placement-service')

import { PLACEMENT_VERSION } from '@diagram-builder/core'
import { generateToken } from '../auth/jwt'
import { resetApiConfig } from '../config'
import { runQuery } from '../database/query-utils'
import { getPlacement, savePlacement } from '../services/placement-service'
import { startTestServer } from '../test-utils/test-server'

const URL = '/api/graph/repo-1/placement'
const ORIGIN = 'http://localhost:5173'
const placement = {
  version: PLACEMENT_VERSION,
  plots: [['src/a.ts', 1.5, -2, 4]],
  districts: [['.', 0, 6.28, 0, 16]],
  libraries: [],
}
const members = (...list: Array<[string, string]>) => ({
  members: JSON.stringify(list.map(([userId, role]) => ({ userId, role, joinedAt: 'now' }))),
})
const bearer = (user: string) => `Bearer ${generateToken(user)}`
const bigBody = (valid: boolean) =>
  valid ? 'x'.repeat(900_000) : '{"broken":'.padEnd(900_000, 'x')

describe('placement route: roles', () => {
  let server: Server

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long-for-testing'
    const { default: app } = await import('../index')
    server = await startTestServer(app)
  })
  afterAll(() => void server.close())
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(runQuery).mockResolvedValue([
      members(
        ['owner1', 'owner'],
        ['admin1', 'admin'],
        ['editor1', 'editor'],
        ['viewer1', 'viewer']
      ),
    ])
    vi.mocked(savePlacement).mockResolvedValue(placement as never)
    vi.mocked(getPlacement).mockResolvedValue({ own: null, previous: null })
  })

  const put = (user: string) =>
    request(server).put(URL).set('Authorization', bearer(user)).send(placement)

  it.each(['owner1', 'admin1', 'editor1'])('%s may save', async (user) => {
    const res = await put(user)
    expect(res.status).toBe(200)
    expect(savePlacement).toHaveBeenCalledTimes(1)
  })

  it('a viewer gets 403 (RFC 7807) on PUT and 200 on GET', async () => {
    const res = await put('viewer1')
    expect(res.status).toBe(403)
    expect(res.body).toMatchObject({ status: 403, title: 'Access denied', instance: URL })
    expect(res.headers['content-type']).toContain('application/json')
    expect(savePlacement).not.toHaveBeenCalled()
    const read = await request(server).get(URL).set('Authorization', bearer('viewer1'))
    expect(read.status).toBe(200)
  })

  it('a non-member gets 403 on PUT and GET, as before', async () => {
    expect((await put('mallory')).status).toBe(403)
    expect((await request(server).get(URL).set('Authorization', bearer('mallory'))).status).toBe(
      403
    )
  })
})

describe('placement route: order of the checks', () => {
  let server: Server
  const saved = { ...process.env }

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long-for-testing'
    process.env.RATE_LIMIT_MAX_REQUESTS = '4'
    process.env.AUTH_RATE_LIMIT_MAX_REQUESTS = '2'
    process.env.RATE_LIMIT_WINDOW_MS = '600000'
    resetApiConfig()
    vi.resetModules()
    const { default: app } = await import('../index')
    server = await startTestServer(app)
  })
  afterAll(() => {
    server.close()
    process.env = { ...saved }
    resetApiConfig()
  })
  beforeEach(() => {
    vi.mocked(runQuery).mockResolvedValue([members(['editor1', 'editor'])])
  })

  const raw = (token: string | null, body: string) => {
    const req = request(server)
      .put(URL)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'application/json')
    return (token ? req.set('Authorization', token) : req).send(body)
  }

  it('answers 401 without parsing the body: a body that is no JSON gives 401, not 400', async () => {
    const res = await raw(null, bigBody(false))
    expect(res.status).toBe(401)
    expect(res.body).toMatchObject({ status: 401, instance: URL })
    expect(res.headers['content-type']).toContain('application/json')
    expect(res.headers['access-control-allow-origin']).toBe(ORIGIN)
  })

  it('answers 401 for a bad token, also with a 1 MB body', async () => {
    expect((await raw('Bearer nonsense', 'x'.repeat(1_100_000))).status).toBe(401)
  })

  it('still parses the body of a signed-in caller (400 for bad JSON), and counts each request once', async () => {
    // The first two requests above used 2 of 4; this makes 3
    const res = await raw(bearer('editor1'), '{"broken":')
    expect(res.status).toBe(400)
    // The 4th is still let through: nothing was counted twice
    expect((await raw(bearer('editor1'), '{"broken":')).status).toBe(400)
  })

  it('answers 429 over the limit, without parsing the body and with CORS headers', async () => {
    const res = await raw(bearer('editor1'), bigBody(false))
    expect(res.status).toBe(429)
    expect(res.body).toMatchObject({ status: 429, title: 'Too many requests' })
    expect(res.headers['content-type']).toContain('application/problem+json')
    expect(res.headers['access-control-allow-origin']).toBe(ORIGIN)
    expect(savePlacement).not.toHaveBeenCalled()
  })
})

describe('login limiter', () => {
  it('still limits login after the move', async () => {
    const saved = { ...process.env }
    process.env.AUTH_RATE_LIMIT_MAX_REQUESTS = '2'
    process.env.RATE_LIMIT_MAX_REQUESTS = '50'
    process.env.RATE_LIMIT_WINDOW_MS = '600000'
    resetApiConfig()
    vi.resetModules()
    const { default: app } = await import('../index')
    const server = await startTestServer(app)
    try {
      const login = () =>
        request(server).post('/api/auth/login').send({ username: 'x', password: 'y' })
      const statuses = [(await login()).status, (await login()).status, (await login()).status]
      expect(statuses.slice(0, 2)).not.toContain(429)
      expect(statuses[2]).toBe(429)
    } finally {
      server.close()
      process.env = saved
      resetApiConfig()
    }
  })
})
