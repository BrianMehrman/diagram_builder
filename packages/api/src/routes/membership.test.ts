/**
 * Workspace membership on the codebase, graph, export and viewpoint routes.
 * Every route must stop at the membership check: the service behind it is never reached.
 */

import { describe, it, expect, beforeAll, vi, beforeEach } from 'vitest'
import type { Server } from 'node:http'
import request from 'supertest'
import express from 'express'
import { workspacesRouter } from './workspaces'
import { graphRouter } from './graph'
import { exportRouter } from './export'
import { viewpointsRouter } from './viewpoints'
import { errorHandler } from '../middleware/error-handler'
import { generateToken } from '../auth/jwt'
import { startTestServer } from '../test-utils/test-server'
import { ForbiddenError } from '../errors'
import * as access from '../services/access-control'
import * as codebaseService from '../services/codebase-service'
import * as graphService from '../services/graph-service'
import * as placementService from '../services/placement-service'
import * as exportService from '../services/export-service'
import * as viewpointService from '../services/viewpoint-service'

vi.mock('../services/access-control', () => ({
  assertWorkspaceMember: vi.fn(),
  assertRepositoryAccess: vi.fn(),
  assertRepositoryRole: vi.fn(),
}))
vi.mock('../services/codebase-service')
vi.mock('../services/graph-service')
vi.mock('../services/placement-service')
vi.mock('../services/export-service')
vi.mock('../services/viewpoint-service')
vi.mock('../services/workspace-service')

const denied = () => Promise.reject(new ForbiddenError('Access denied', 'not a member'))

describe('membership checks', () => {
  let app: Server
  let auth: string

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long-for-testing'
    auth = `Bearer ${generateToken('outsider')}`
    const api = express()
    api.use(express.json())
    api.use('/api/workspaces', workspacesRouter)
    api.use('/api/graph', graphRouter)
    api.use('/api/export', exportRouter)
    api.use('/api/viewpoints', viewpointsRouter)
    api.use(errorHandler)
    app = await startTestServer(api)
    return () => void app.close()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(access.assertWorkspaceMember).mockImplementation(denied)
    vi.mocked(access.assertRepositoryAccess).mockImplementation(denied)
    vi.mocked(access.assertRepositoryRole).mockImplementation(denied)
  })

  function expectProblem(res: request.Response) {
    expect(res.status).toBe(403)
    expect(res.headers['content-type']).toContain('application/json')
    expect(res.body).toMatchObject({ status: 403, title: 'Access denied' })
    expect(res.body.type).toContain('forbidden')
  }

  describe('codebase routes', () => {
    const base = '/api/workspaces/ws-1/codebases'

    it('POST import', async () => {
      const res = await request(app)
        .post(base)
        .set('Authorization', auth)
        .send({ source: 'https://github.com/a/b.git', type: 'git' })
      expectProblem(res)
      expect(codebaseService.importCodebase).not.toHaveBeenCalled()
    })

    it('GET list', async () => {
      expectProblem(await request(app).get(base).set('Authorization', auth))
      expect(codebaseService.listWorkspaceCodebases).not.toHaveBeenCalled()
    })

    it('GET one', async () => {
      expectProblem(await request(app).get(`${base}/cb-1`).set('Authorization', auth))
      expect(codebaseService.getCodebaseById).not.toHaveBeenCalled()
    })

    it('DELETE', async () => {
      expectProblem(await request(app).delete(`${base}/cb-1`).set('Authorization', auth))
      expect(codebaseService.deleteCodebase).not.toHaveBeenCalled()
    })

    it('PATCH retry', async () => {
      expectProblem(await request(app).patch(`${base}/cb-1/retry`).set('Authorization', auth))
      expect(codebaseService.retryCodebaseImport).not.toHaveBeenCalled()
    })

    it('checks the workspace named in the URL for the signed-in user', async () => {
      await request(app).get(base).set('Authorization', auth)
      expect(access.assertWorkspaceMember).toHaveBeenCalledWith('ws-1', 'outsider')
    })
  })

  describe('graph routes', () => {
    it.each([
      ['GET /:repoId', '/api/graph/repo-1'],
      ['GET node', '/api/graph/repo-1/node/n1'],
      ['GET dependencies', '/api/graph/repo-1/dependencies/n1'],
      ['GET parse-result', '/api/graph/repo-1/parse-result'],
      ['GET tier', '/api/graph/repo-1/tier/2'],
    ])('%s', async (_name, url) => {
      expectProblem(await request(app).get(url).set('Authorization', auth))
      expect(graphService.getFullGraph).not.toHaveBeenCalled()
      expect(graphService.getNodeDetails).not.toHaveBeenCalled()
      expect(graphService.getNodeDependencies).not.toHaveBeenCalled()
      expect(graphService.getParseResult).not.toHaveBeenCalled()
      expect(access.assertRepositoryAccess).toHaveBeenCalledWith('repo-1', 'outsider')
    })

    it.each(['get', 'put'] as const)('%s placement', async (method) => {
      const url = '/api/graph/repo-1/placement'
      expectProblem(await request(app)[method](url).set('Authorization', auth))
      expect(placementService.getPlacement).not.toHaveBeenCalled()
      expect(placementService.savePlacement).not.toHaveBeenCalled()
      const check = method === 'get' ? access.assertRepositoryAccess : access.assertRepositoryRole
      expect(check).toHaveBeenCalledWith(
        'repo-1',
        'outsider',
        ...(method === 'put' ? [expect.anything()] : [])
      )
    })
  })

  describe('export routes', () => {
    it.each(['plantuml', 'mermaid', 'drawio', 'gltf', 'image'])('POST %s', async (format) => {
      const res = await request(app)
        .post(`/api/export/${format}`)
        .set('Authorization', auth)
        .send({ repoId: 'repo-1', format: 'png' })
      expectProblem(res)
      expect(exportService.exportPlantUML).not.toHaveBeenCalled()
      expect(exportService.exportMermaid).not.toHaveBeenCalled()
      expect(exportService.exportDrawio).not.toHaveBeenCalled()
      expect(exportService.exportGLTF).not.toHaveBeenCalled()
      expect(exportService.exportImage).not.toHaveBeenCalled()
    })
  })

  describe('viewpoint routes', () => {
    it('POST create for a repository the user cannot reach', async () => {
      const res = await request(app)
        .post('/api/viewpoints')
        .set('Authorization', auth)
        .send({
          repositoryId: 'repo-1',
          name: 'v',
          camera: { position: { x: 0, y: 0, z: 0 }, target: { x: 0, y: 0, z: 0 } },
        })
      expectProblem(res)
      expect(viewpointService.createViewpoint).not.toHaveBeenCalled()
    })

    it('GET list by repository', async () => {
      expectProblem(
        await request(app).get('/api/viewpoints/repository/repo-1').set('Authorization', auth)
      )
      expect(viewpointService.listViewpoints).not.toHaveBeenCalled()
    })
  })
})
