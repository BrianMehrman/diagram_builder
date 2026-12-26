/**
 * JWT token generation and validation
 *
 * Handles JWT token lifecycle for authentication across REST API, WebSocket, and CLI
 * Tokens expire after 24 hours and must be passed in Authorization: Bearer header
 */

import jwt from 'jsonwebtoken'

/**
 * JWT payload structure
 * Contains user identifier and standard JWT claims
 */
export interface JWTPayload {
  userId: string
  iat: number // Issued at timestamp
  exp: number // Expiration timestamp
}

/**
 * Token expiration duration when JWT_EXPIRES_IN is not set: 24 hours
 */
export const TOKEN_EXPIRATION = '24h'

/**
 * How long a new token lives: JWT_EXPIRES_IN (seconds, or a number with s, m, h or d), else 24h.
 *
 * @throws Error when JWT_EXPIRES_IN is set to something else
 */
export function tokenExpiration(value: string | undefined = process.env.JWT_EXPIRES_IN): string {
  if (value === undefined || value === '') return TOKEN_EXPIRATION
  if (!/^[1-9]\d*[smhd]?$/.test(value)) {
    throw new Error(`JWT_EXPIRES_IN must be seconds or a number with s, m, h or d, got "${value}"`)
  }
  return value
}

type SignExpiry = NonNullable<jwt.SignOptions['expiresIn']>

/** The lifetime in the form jsonwebtoken reads: bare digits are seconds, not milliseconds */
function signingLifetime(): SignExpiry {
  const lifetime = tokenExpiration()
  return /^\d+$/.test(lifetime) ? Number(lifetime) : (lifetime as SignExpiry)
}

/**
 * Generate a JWT token for the given user ID or payload
 *
 * @param userIdOrPayload - User ID string or payload object with userId
 * @param secret - JWT secret key (defaults to environment variable)
 * @returns Signed JWT token string
 */
export function generateToken(
  userIdOrPayload: string | (Omit<JWTPayload, 'iat' | 'exp'> & Record<string, unknown>),
  secret?: string
): string {
  const jwtSecret = secret || process.env.JWT_SECRET

  if (!jwtSecret) {
    throw new Error('JWT_SECRET is not configured')
  }

  // If it's a string, wrap it in an object
  // If it's already an object, use it directly
  const payload =
    typeof userIdOrPayload === 'string' ? { userId: userIdOrPayload } : userIdOrPayload

  return jwt.sign(payload, jwtSecret, { expiresIn: signingLifetime() })
}

/**
 * Verify and decode a JWT token
 *
 * @param token - JWT token string to verify
 * @param secret - JWT secret key (defaults to environment variable)
 * @returns Decoded JWT payload
 * @throws Error if token is invalid, expired, or malformed
 */
export function verifyToken(token: string, secret?: string): JWTPayload {
  const jwtSecret = secret || process.env.JWT_SECRET

  if (!jwtSecret) {
    throw new Error('JWT_SECRET is not configured')
  }

  return jwt.verify(token, jwtSecret) as JWTPayload
}
