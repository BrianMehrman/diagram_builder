/**
 * Rate limiting and reverse proxy settings
 *
 * Applies the RATE_LIMIT_* settings to /api, with a stricter limit on login.
 * Behind nginx every request arrives from the proxy, so the limiter can only tell clients apart
 * when Express is told how many proxies to trust (TRUST_PROXY).
 */

import type { Request, Response, RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { ApiConfig } from '../config'
import { afterBody } from './after-body'

export type TrustProxySetting = boolean | number | string

type RateLimitSettings = Pick<
  ApiConfig,
  | 'NODE_ENV'
  | 'RATE_LIMIT_ENABLED'
  | 'RATE_LIMIT_WINDOW_MS'
  | 'RATE_LIMIT_MAX_REQUESTS'
  | 'AUTH_RATE_LIMIT_MAX_REQUESTS'
>

export interface ResolvedRateLimits {
  enabled: boolean
  windowMs: number
  /** Requests per window per address, all /api routes */
  maxRequests: number
  /** Login attempts per window per address */
  maxLoginAttempts: number
}

/** Outside production the browser test suite sends thousands of requests from one address */
const DEVELOPMENT_MAX_REQUESTS = 10000
const DEVELOPMENT_MAX_LOGIN_ATTEMPTS = 1000
const PRODUCTION_MAX_LOGIN_ATTEMPTS = 10

/**
 * Works out the limits. An explicit RATE_LIMIT_MAX_REQUESTS always wins; without one,
 * production uses the documented default (100) and other environments a high ceiling.
 */
export function resolveRateLimits(
  config: RateLimitSettings,
  env: NodeJS.ProcessEnv = process.env
): ResolvedRateLimits {
  const production = config.NODE_ENV === 'production'
  const explicitMax =
    env.RATE_LIMIT_MAX_REQUESTS !== undefined && env.RATE_LIMIT_MAX_REQUESTS !== ''
  return {
    enabled: config.RATE_LIMIT_ENABLED,
    windowMs: config.RATE_LIMIT_WINDOW_MS,
    maxRequests:
      explicitMax || production ? config.RATE_LIMIT_MAX_REQUESTS : DEVELOPMENT_MAX_REQUESTS,
    maxLoginAttempts:
      config.AUTH_RATE_LIMIT_MAX_REQUESTS ??
      (production ? PRODUCTION_MAX_LOGIN_ATTEMPTS : DEVELOPMENT_MAX_LOGIN_ATTEMPTS),
  }
}

/**
 * Reads TRUST_PROXY for Express. Unset or `false` trusts no proxy, which is the default.
 * A number is how many proxies sit in front of the API; a string is an address list
 * (`loopback`, `10.0.0.0/8`). `true` is refused: it trusts every client, which lets anyone
 * choose the address the rate limit sees.
 */
export function parseTrustProxy(value: string | undefined): TrustProxySetting {
  const text = (value ?? '').trim()
  if (text === '' || text.toLowerCase() === 'false') return false
  if (text.toLowerCase() === 'true') {
    throw new Error(
      'TRUST_PROXY=true trusts every client. Set the number of proxies in front of the API (for example 1) or a list of proxy addresses.'
    )
  }
  if (/^\d+$/.test(text)) {
    const hops = Number(text)
    return hops === 0 ? false : hops
  }
  return text
}

function problemResponse(limit: number, windowMs: number, detail: string) {
  return (req: Request, res: Response): void => {
    const retryAfterSeconds = Math.ceil(windowMs / 1000)
    // The limit comes before the parser, so the body is unread
    afterBody(req, res, () => {
      res
        .status(429)
        .set('Retry-After', String(retryAfterSeconds))
        .type('application/problem+json')
        .json({
          type: 'https://diagram-builder.io/errors/too-many-requests',
          title: 'Too many requests',
          status: 429,
          detail: `${detail} (limit ${limit} per ${Math.round(windowMs / 1000)} seconds)`,
          instance: req.originalUrl.split('?')[0] ?? req.path,
        })
    })
  }
}

/** Limit for every /api route, or a pass-through when disabled */
export function createApiRateLimiter(limits: ResolvedRateLimits): RequestHandler {
  if (!limits.enabled) return (_req, _res, next) => next()
  return rateLimit({
    windowMs: limits.windowMs,
    limit: limits.maxRequests,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: problemResponse(limits.maxRequests, limits.windowMs, 'Rate limit exceeded'),
  })
}

/** Stricter limit for /api/auth/login */
export function createLoginRateLimiter(limits: ResolvedRateLimits): RequestHandler {
  if (!limits.enabled) return (_req, _res, next) => next()
  return rateLimit({
    windowMs: limits.windowMs,
    limit: limits.maxLoginAttempts,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: problemResponse(limits.maxLoginAttempts, limits.windowMs, 'Too many login attempts'),
  })
}
