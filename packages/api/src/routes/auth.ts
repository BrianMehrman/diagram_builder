/**
 * Authentication Routes
 *
 * Handles JWT token generation and refresh
 * Supports email/password authentication for testing
 */

import { timingSafeEqual } from 'node:crypto'
import { Router, Request, Response } from 'express'
import { generateToken } from '../auth/jwt'
import { authenticate } from '../middleware/auth'
import { ValidationError } from '../errors'
import { createModuleLogger } from '../logger'

export const authRouter = Router()

const log = createModuleLogger('auth')

/**
 * Token response interface
 */
interface TokenResponse {
  token: string
  expiresIn: number // seconds
  user: {
    userId: string
    email: string
  }
}

/**
 * Login request body interface
 */
interface LoginRequest {
  email?: unknown
  password?: unknown
  userId?: unknown // Legacy support
}

/**
 * The one built-in account. There are no user accounts yet (follow-up: real accounts with
 * hashed passwords). In production its credentials must come from the environment; the
 * defaults below exist only for development and tests.
 */
function getTestUser(): { userId: string; email: string; password: string } {
  const email = process.env.TEST_USER_EMAIL
  const password = process.env.TEST_USER_PASSWORD
  if (process.env.NODE_ENV === 'production') {
    if (!email || !password) {
      throw new Error('TEST_USER_EMAIL and TEST_USER_PASSWORD must be set in production')
    }
    return { userId: 'test-user-123', email, password }
  }
  return {
    userId: 'test-user-123',
    email: email || 'test@example.com',
    password: password || 'testpassword123',
  }
}

/** Compares secrets without leaking where they differ */
function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

function authenticationFailed(res: Response, detail: string): void {
  res.status(401).json({
    type: 'https://tools.ietf.org/html/rfc7807',
    title: 'Authentication Failed',
    status: 401,
    detail,
  })
}

/**
 * POST /api/auth/login
 * Authenticate user and generate JWT token
 *
 * Accepts email/password, or (outside production) a bare userId
 */
authRouter.post('/login', (req: Request, res: Response) => {
  const { email, password, userId } = req.body as LoginRequest

  let authenticatedUserId: string
  let userEmail: string

  // Support email/password login
  if (email && password) {
    if (typeof email !== 'string' || typeof password !== 'string') {
      throw new ValidationError('Invalid credentials', 'Email and password must be strings')
    }

    // Validate against test user
    const testUser = getTestUser()
    if (safeEqual(email, testUser.email) && safeEqual(password, testUser.password)) {
      authenticatedUserId = testUser.userId
      userEmail = testUser.email
    } else {
      log.warn('login.failed', { reason: 'invalid credentials' })
      authenticationFailed(res, 'Invalid email or password')
      return
    }
  }
  // Legacy: userId-only login, for development and tests only. It signs anyone in as anyone.
  else if (userId && typeof userId === 'string') {
    if (process.env.NODE_ENV === 'production') {
      log.warn('login.failed', { reason: 'userId login is not available in production' })
      authenticationFailed(res, 'Sign in with email and password')
      return
    }
    authenticatedUserId = userId
    userEmail = `${userId}@example.com`
  } else {
    throw new ValidationError('Invalid login request', 'Email and password, or userId is required')
  }

  const token = generateToken(authenticatedUserId)
  const expiresIn = 24 * 60 * 60 // 24 hours in seconds

  log.info('login.success', { userId: authenticatedUserId })
  const response: TokenResponse = {
    token,
    expiresIn,
    user: {
      userId: authenticatedUserId,
      email: userEmail,
    },
  }

  res.json(response)
})

/**
 * POST /api/auth/refresh
 * Refresh an existing JWT token
 *
 * Requires valid authentication
 * Generates a new token with extended expiration
 */
authRouter.post('/refresh', authenticate, (req: Request, res: Response) => {
  if (!req.user) {
    throw new ValidationError('Missing user', 'User information not found in request')
  }

  log.info('token.refresh', { userId: req.user.userId })
  const token = generateToken(req.user.userId)
  const expiresIn = 24 * 60 * 60 // 24 hours in seconds

  const response: TokenResponse = {
    token,
    expiresIn,
    user: {
      userId: req.user.userId,
      email: `${req.user.userId}@example.com`,
    },
  }

  res.json(response)
})
