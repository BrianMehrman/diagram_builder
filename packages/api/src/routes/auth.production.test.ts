import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest'
import type { Server } from 'node:http'
import request from 'supertest'
import express from 'express'
import { authRouter } from './auth'
import { errorHandler } from '../middleware/error-handler'
import { startTestServer } from '../test-utils/test-server'

describe('POST /api/auth/login outside development', () => {
  let app: Server
  const saved = { ...process.env }

  beforeAll(async () => {
    const api = express()
    api.use(express.json())
    api.use('/api/auth', authRouter)
    api.use(errorHandler)
    app = await startTestServer(api)
    return () => void app.close()
  })

  afterEach(() => {
    process.env = { ...saved }
  })

  afterAll(() => {
    process.env = saved
  })

  it('refuses a userId-only login in production', async () => {
    process.env.NODE_ENV = 'production'
    process.env.TEST_USER_EMAIL = 'ops@example.com'
    process.env.TEST_USER_PASSWORD = 'a-long-production-password'
    const res = await request(app).post('/api/auth/login').send({ userId: 'anyone' }).expect(401)
    expect(res.body).toMatchObject({ status: 401, title: 'Authentication Failed' })
    expect(res.body.token).toBeUndefined()
  })

  it('still allows a userId-only login in development and test', async () => {
    for (const env of ['development', 'test']) {
      process.env.NODE_ENV = env
      await request(app).post('/api/auth/login').send({ userId: 'someone' }).expect(200)
    }
  })

  it('accepts the configured credentials in production', async () => {
    process.env.NODE_ENV = 'production'
    process.env.TEST_USER_EMAIL = 'ops@example.com'
    process.env.TEST_USER_PASSWORD = 'a-long-production-password'
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ops@example.com', password: 'a-long-production-password' })
      .expect(200)
    expect(res.body.token).toEqual(expect.any(String))
  })

  it('does not accept the built-in default credentials in production', async () => {
    process.env.NODE_ENV = 'production'
    process.env.TEST_USER_EMAIL = 'ops@example.com'
    process.env.TEST_USER_PASSWORD = 'a-long-production-password'
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'test@example.com', password: 'testpassword123' })
      .expect(401)
  })

  it('fails with a clear message when production credentials are not configured', async () => {
    process.env.NODE_ENV = 'production'
    delete process.env.TEST_USER_EMAIL
    delete process.env.TEST_USER_PASSWORD
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'test@example.com', password: 'testpassword123' })
      .expect(500)
    expect(res.body.detail).toMatch(
      /TEST_USER_EMAIL and TEST_USER_PASSWORD must be set in production/
    )
  })

  it('reads the test credentials when the request is made, not when the module loads', async () => {
    process.env.NODE_ENV = 'test'
    process.env.TEST_USER_EMAIL = 'late@example.com'
    process.env.TEST_USER_PASSWORD = 'late-password'
    await request(app)
      .post('/api/auth/login')
      .send({ email: 'late@example.com', password: 'late-password' })
      .expect(200)
  })
})
