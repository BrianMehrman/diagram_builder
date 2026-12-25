import { describe, it, expect, beforeAll } from 'vitest'
import type { Server } from 'node:http'
import request from 'supertest'
import express from 'express'
import { corsMiddleware } from './cors-config'
import { startTestServer } from '../test-utils/test-server'

describe('CORS Configuration', () => {
  let app: Server

  beforeAll(async () => {
    const api = express()
    api.use(corsMiddleware)
    api.get('/test', (_req, res) => {
      res.json({ message: 'test' })
    })

    app = await startTestServer(api)
    return () => void app.close()
  })

  it('should handle preflight OPTIONS request', async () => {
    const response = await request(app)
      .options('/test')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'GET')

    expect(response.status).toBe(204)
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173')
    expect(response.headers['access-control-allow-credentials']).toBe('true')
  })

  it('should include CORS headers in actual request', async () => {
    const response = await request(app).get('/test').set('Origin', 'http://localhost:5173')

    expect(response.status).toBe(200)
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173')
    expect(response.headers['access-control-allow-credentials']).toBe('true')
  })

  it('should allow configured methods', async () => {
    const response = await request(app)
      .options('/test')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST')

    expect(response.status).toBe(204)
    const allowedMethods = response.headers['access-control-allow-methods']
    expect(allowedMethods).toContain('GET')
    expect(allowedMethods).toContain('POST')
    expect(allowedMethods).toContain('PUT')
    expect(allowedMethods).toContain('DELETE')
  })

  it('should allow configured headers', async () => {
    const response = await request(app)
      .options('/test')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'Authorization,Content-Type')

    expect(response.status).toBe(204)
    const allowedHeaders = response.headers['access-control-allow-headers']
    expect(allowedHeaders).toContain('Authorization')
    expect(allowedHeaders).toContain('Content-Type')
  })
})
