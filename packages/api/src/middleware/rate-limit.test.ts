import { describe, it, expect } from 'vitest'
import express from 'express'
import request from 'supertest'
import {
  createApiRateLimiter,
  createLoginRateLimiter,
  parseTrustProxy,
  resolveRateLimits,
  type ResolvedRateLimits,
} from './rate-limit'
import { errorHandler } from './error-handler'

const base = {
  NODE_ENV: 'production' as const,
  RATE_LIMIT_ENABLED: true,
  RATE_LIMIT_WINDOW_MS: 60000,
  RATE_LIMIT_MAX_REQUESTS: 100,
  AUTH_RATE_LIMIT_MAX_REQUESTS: undefined,
}

describe('resolveRateLimits', () => {
  it('uses the documented limits in production', () => {
    const limits = resolveRateLimits(base, {})
    expect(limits).toMatchObject({
      enabled: true,
      windowMs: 60000,
      maxRequests: 100,
      maxLoginAttempts: 10,
    })
  })

  it('uses a high ceiling in development and test unless a limit is set', () => {
    for (const NODE_ENV of ['development', 'test'] as const) {
      const limits = resolveRateLimits({ ...base, NODE_ENV }, {})
      expect(limits.maxRequests).toBeGreaterThanOrEqual(10000)
      expect(limits.maxLoginAttempts).toBeGreaterThanOrEqual(1000)
    }
  })

  it('honors an explicit RATE_LIMIT_MAX_REQUESTS in every environment', () => {
    const limits = resolveRateLimits(
      { ...base, NODE_ENV: 'development', RATE_LIMIT_MAX_REQUESTS: 7 },
      { RATE_LIMIT_MAX_REQUESTS: '7' }
    )
    expect(limits.maxRequests).toBe(7)
  })

  it('honors an explicit login limit', () => {
    expect(
      resolveRateLimits({ ...base, AUTH_RATE_LIMIT_MAX_REQUESTS: 3 }, {}).maxLoginAttempts
    ).toBe(3)
  })
})

describe('parseTrustProxy', () => {
  it('does not trust anyone by default', () => {
    expect(parseTrustProxy(undefined)).toBe(false)
    expect(parseTrustProxy('')).toBe(false)
    expect(parseTrustProxy('false')).toBe(false)
    expect(parseTrustProxy('0')).toBe(false)
  })

  it('accepts a hop count or an address list', () => {
    expect(parseTrustProxy('1')).toBe(1)
    expect(parseTrustProxy('loopback, 10.0.0.0/8')).toBe('loopback, 10.0.0.0/8')
  })

  it('refuses to trust every client', () => {
    expect(() => parseTrustProxy('true')).toThrow(/trusts every client/)
  })
})

function appWith(limits: ResolvedRateLimits, trustProxy: boolean | number | string = false) {
  const app = express()
  app.set('trust proxy', trustProxy)
  app.use('/api/auth/login', createLoginRateLimiter(limits))
  app.use('/api', createApiRateLimiter(limits))
  app.get('/api/ping', (_req, res) => void res.json({ ok: true }))
  app.post('/api/auth/login', (_req, res) => void res.json({ ok: true }))
  app.use(errorHandler)
  return app
}

const limits = (over: Partial<ResolvedRateLimits> = {}): ResolvedRateLimits => ({
  enabled: true,
  windowMs: 60000,
  maxRequests: 3,
  maxLoginAttempts: 2,
  ...over,
})

describe('rate limiters', () => {
  it('answers the request after the limit with an RFC 7807 429', async () => {
    const app = appWith(limits())
    for (let i = 0; i < 3; i++) await request(app).get('/api/ping').expect(200)
    const res = await request(app).get('/api/ping').expect(429)
    expect(res.headers['content-type']).toContain('application/problem+json')
    expect(res.headers['retry-after']).toBeDefined()
    expect(res.body).toMatchObject({
      status: 429,
      title: 'Too many requests',
      instance: '/api/ping',
    })
    expect(res.body.type).toBeDefined()
  })

  it('limits login more strictly than the rest of the API', async () => {
    const app = appWith(limits({ maxRequests: 100 }))
    await request(app).post('/api/auth/login').expect(200)
    await request(app).post('/api/auth/login').expect(200)
    await request(app).post('/api/auth/login').expect(429)
    await request(app).get('/api/ping').expect(200)
  })

  it('lets everything through when disabled', async () => {
    const app = appWith(limits({ enabled: false, maxRequests: 1 }))
    for (let i = 0; i < 5; i++) await request(app).get('/api/ping').expect(200)
  })

  it('does not let a client choose its own address through X-Forwarded-For by default', async () => {
    const app = appWith(limits({ maxRequests: 2 }))
    await request(app).get('/api/ping').set('X-Forwarded-For', '1.1.1.1').expect(200)
    await request(app).get('/api/ping').set('X-Forwarded-For', '2.2.2.2').expect(200)
    await request(app).get('/api/ping').set('X-Forwarded-For', '3.3.3.3').expect(429)
  })

  it('tells clients apart by forwarded address when one proxy is trusted', async () => {
    const app = appWith(limits({ maxRequests: 1 }), 1)
    await request(app).get('/api/ping').set('X-Forwarded-For', '1.1.1.1').expect(200)
    await request(app).get('/api/ping').set('X-Forwarded-For', '2.2.2.2').expect(200)
    await request(app).get('/api/ping').set('X-Forwarded-For', '1.1.1.1').expect(429)
  })
})
