/**
 * The placement routes, through the real app: the body limits and error format are part of it.
 */

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Server } from 'node:http'
import request from 'supertest'

vi.mock('../services/access-control', () => ({
  assertRepositoryAccess: vi.fn(async () => undefined),
  assertRepositoryRole: vi.fn(async () => undefined),
  assertWorkspaceMember: vi.fn(async () => undefined),
}))
vi.mock('../services/placement-service')

import { PLACEMENT_LIMITS, PLACEMENT_VERSION } from '@diagram-builder/core'
import app from '../index'
import { generateToken } from '../auth/jwt'
import { ForbiddenError } from '../errors'
import { assertRepositoryAccess, assertRepositoryRole } from '../services/access-control'
import { getPlacement, savePlacement } from '../services/placement-service'
import { startTestServer } from '../test-utils/test-server'

const URL = '/api/graph/repo-1/placement'
const placement = {
  version: PLACEMENT_VERSION,
  plots: [['src/a.ts', 1.5, -2, 4]],
  districts: [['.', 0, 6.28, 0, 16]],
  libraries: [['external:react', 30, -4.5]],
}

describe('placement routes', () => {
  let server: Server
  let auth: string

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long-for-testing'
    auth = `Bearer ${generateToken('alice')}`
    server = await startTestServer(app)
    return () => void server.close()
  })
  beforeEach(() => vi.clearAllMocks())

  const put = (body: unknown) =>
    request(server)
      .put(URL)
      .set('Authorization', auth)
      .set('Content-Type', 'application/json')
      .send(typeof body === 'string' ? body : JSON.stringify(body))

  function expectProblem(res: request.Response, status: number) {
    expect(res.status).toBe(status)
    expect(res.body).toMatchObject({ status, instance: URL })
    expect(res.body.title).toBeTruthy()
    expect(savePlacement).not.toHaveBeenCalled()
  }

  it('answer 401 without a token', async () => {
    expect((await request(server).get(URL)).status).toBe(401)
    expect((await request(server).put(URL).send(placement)).status).toBe(401)
    expect(getPlacement).not.toHaveBeenCalled()
    expect(savePlacement).not.toHaveBeenCalled()
  })

  it('GET returns the own and the previous placement', async () => {
    vi.mocked(getPlacement).mockResolvedValue({ own: null, previous: placement as never })
    const res = await request(server).get(URL).set('Authorization', auth)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ own: null, previous: placement })
    expect(getPlacement).toHaveBeenCalledWith('repo-1')
  })

  it('PUT saves the body and returns the stored placement, which may be another one', async () => {
    const stored = { ...placement, plots: [] }
    vi.mocked(savePlacement).mockResolvedValue(stored as never)
    const res = await put(placement)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ own: stored })
    expect(savePlacement).toHaveBeenCalledWith('repo-1', placement)
  })

  it.each([
    ['nothing', {}],
    ['a list', []],
    ['no version', { ...placement, version: undefined }],
    ['a text as coordinate', { ...placement, plots: [['a', '1', 2, 4]] }],
    ['a missing coordinate', { ...placement, plots: [['a', 1, 2]] }],
    [
      'a number that is not finite',
      `{"version":${PLACEMENT_VERSION},"plots":[["a",1e999,0,4]],"districts":[],"libraries":[]}`,
    ],
    ['a version the server does not know', { ...placement, version: PLACEMENT_VERSION + 1 }],
    ['an older version', { ...placement, version: 1 }],
    ['no center district', { ...placement, districts: [['src', 0, 3, 20, 40]] }],
    ['a plot too far away', { ...placement, plots: [['a', PLACEMENT_LIMITS.distance + 1, 0, 4]] }],
    ['a plot without a size', { ...placement, plots: [['a', 0, 0, 0]] }],
    [
      'a ground that is too large',
      { ...placement, districts: [['.', 0, 6.28, 0, PLACEMENT_LIMITS.distance + 1]] },
    ],
    ['an arc of more than a circle', { ...placement, districts: [['.', 0, 7, 0, 16]] }],
    ['a library too far away', { ...placement, libraries: [['external:react', 0, -1e9]] }],
    ['an unknown field', { ...placement, workspaceId: 'someone-elses' }],
    ['no libraries', { ...placement, libraries: undefined }],
    ['damaged JSON', '{"version":2,'],
  ])('PUT answers 400 for %s', async (_name, body) => {
    expectProblem(await put(body), 400)
  })

  it('PUT says which field is wrong', async () => {
    const res = await put({ ...placement, districts: [['src', 0, 3, 20, 40]] })
    expect(res.status).toBe(400)
    expect(res.body.detail).toMatch(/^districts: .*center/)
    expect((await put({ ...placement, version: 1 })).body.detail).toMatch(/^version:/)
  })

  it('PUT asks for the role of an editor, GET only for access', async () => {
    vi.mocked(savePlacement).mockResolvedValue(placement as never)
    await put(placement)
    expect(assertRepositoryRole).toHaveBeenCalledWith('repo-1', 'alice', [
      'owner',
      'admin',
      'editor',
    ])
    vi.mocked(getPlacement).mockResolvedValue({ own: null, previous: null })
    await request(server).get(URL).set('Authorization', auth)
    expect(assertRepositoryAccess).toHaveBeenCalledWith('repo-1', 'alice')
    expect(assertRepositoryRole).toHaveBeenCalledTimes(1)
  })

  it('PUT answers 403 when the role is not enough', async () => {
    vi.mocked(assertRepositoryRole).mockRejectedValueOnce(new ForbiddenError('Access denied'))
    expectProblem(await put(placement), 403)
  })

  const ofSize = (bytes: number) => {
    const plots: unknown[] = []
    const row = `folder/${'x'.repeat(80)}`
    for (let i = 0; i * 105 < bytes; i++) plots.push([`${row}${i}`, 1.25, -2.5, 4])
    return JSON.stringify({ ...placement, plots })
  }

  it('PUT accepts 900 KB', async () => {
    const body = ofSize(870_000)
    expect(body.length).toBeGreaterThan(850_000)
    vi.mocked(savePlacement).mockResolvedValue(placement as never)
    expect((await put(body)).status).toBe(200)
  })

  it('PUT answers 413 above 1 MB', async () => {
    expectProblem(await put(ofSize(1_200_000)), 413)
  })

  it('other routes keep the limit of 100 KB', async () => {
    const res = await request(server)
      .post('/api/viewpoints')
      .set('Authorization', auth)
      .send({ name: 'x'.repeat(200_000) })
    expect(res.status).toBe(413)
  })
})
