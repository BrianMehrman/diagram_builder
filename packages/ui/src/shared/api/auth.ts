/**
 * Authentication Token Management
 *
 * IMPORTANT:
 * - In development mode: Auto-authenticates as 'dev-user' (matches API pattern)
 * - In production: Tokens stored in MEMORY ONLY for security
 * - Tokens cleared on page refresh (expected behavior)
 */

/**
 * JWT token stored in memory (module-level variable)
 * NEVER stored in localStorage or sessionStorage
 */
let jwtToken: string | null = null

/**
 * Development mode flag
 * Automatically set to 'dev-user' in development environment
 */
const isDevelopment = import.meta.env.MODE === 'development'

/**
 * Browser tests of the sign-in flow need a signed-out session on the development server.
 * `sessionStorage['diagram-builder:dev-auth'] = 'off'` turns automatic sign-in off for that tab.
 * `isDevelopment` is fixed when the app is built, so production builds never read the key.
 */
export const DEV_AUTH_OFF_KEY = 'diagram-builder:dev-auth'

function devAuthSwitchedOff(): boolean {
  if (!isDevelopment) return false
  try {
    return window.sessionStorage.getItem(DEV_AUTH_OFF_KEY) === 'off'
  } catch {
    return false
  }
}

function devAuthOn(): boolean {
  return isDevelopment && import.meta.env.VITE_DEV_AUTH !== 'false' && !devAuthSwitchedOff()
}

/**
 * Decoded JWT payload shape
 */
interface JwtPayload {
  userId?: string
  sub?: string
}

/**
 * Type guard to check if a parsed value is a JwtPayload
 */
function isJwtPayload(value: unknown): value is JwtPayload {
  return typeof value === 'object' && value !== null
}

/**
 * Set JWT token (memory only)
 */
export function setToken(token: string): void {
  jwtToken = token
}

/**
 * Get JWT token from memory
 * In development mode with dev auth enabled, returns special marker
 * that tells the API to use dev-user (no actual token needed)
 */
export function getToken(): string | null {
  // In development mode, API will auto-assign dev-user if no token provided
  if (devAuthOn() && !jwtToken) {
    return null // API expects no token in dev mode
  }

  return jwtToken
}

/**
 * Clear JWT token from memory
 */
export function clearToken(): void {
  jwtToken = null
}

/**
 * Check if user is authenticated
 * In development mode with dev auth enabled, always returns true
 * In production, checks for valid token
 */
export function isAuthenticated(): boolean {
  // Development mode: auto-authenticated as dev-user
  if (devAuthOn()) {
    return true
  }

  // Production mode: check for token
  return jwtToken !== null
}

/**
 * Get current user ID
 * Returns 'dev-user' in development mode, or decoded token userId in production
 */
export function getCurrentUserId(): string | null {
  if (devAuthOn()) {
    return 'dev-user'
  }

  if (!jwtToken) {
    return null
  }

  try {
    // Decode JWT token to get userId
    const parsed: unknown = JSON.parse(atob(jwtToken.split('.')[1] ?? ''))
    if (!isJwtPayload(parsed)) return null
    return parsed.userId ?? parsed.sub ?? null
  } catch {
    return null
  }
}

/**
 * Check if development mode authentication is enabled
 */
export function isDevModeAuth(): boolean {
  return devAuthOn()
}
