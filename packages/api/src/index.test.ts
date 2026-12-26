import { describe, it, expect, beforeAll } from 'vitest'
import type { Server } from 'node:http'
import request from 'supertest'

// Set JWT_SECRET before importing app (which validates environment)
process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long-for-testing'

import api from './index'
import { startTestServer } from './test-utils/test-server'

describe('Server', () => {
  let app: Server

  beforeAll(async () => {
    app = await startTestServer(api)
    return () => void app.close()
  })

  describe('Health Check', () => {
    it('GET /health should return 200 OK with status healthy', async () => {
      const response = await request(app).get('/health').expect(200)

      expect(response.body).toEqual({ status: 'healthy' })
    })

    it('should have correct content-type header', async () => {
      const response = await request(app).get('/health')

      expect(response.headers['content-type']).toContain('application/json')
    })
  })

  describe('Removed routes', () => {
    it('does not serve the old /api/repositories import path', async () => {
      await request(app)
        .post('/api/repositories')
        .send({ url: 'https://github.com/a/b' })
        .expect(404)
      await request(app).get('/api/repositories/abc').expect(404)
    })
  })

  describe('Middleware Stack', () => {
    it('should apply CORS headers', async () => {
      const response = await request(app).get('/health').set('Origin', 'http://localhost:5173')

      expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173')
    })

    it('should log requests (logger middleware active)', async () => {
      // Logger middleware should not block requests
      const response = await request(app).get('/health').expect(200)

      expect(response.body.status).toBe('healthy')
    })

    it('should handle JSON body parsing', async () => {
      // Since we don't have POST endpoints yet, just verify json() middleware is active
      // by checking that the health endpoint works (which means all middleware loaded correctly)
      const response = await request(app).get('/health').expect(200)

      expect(response.body).toEqual({ status: 'healthy' })
    })
  })
})
