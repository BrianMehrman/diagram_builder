// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'

const post = vi.fn()
const getToken = vi.fn()
const getCurrentUserId = vi.fn()
const isDevModeAuth = vi.fn()

vi.mock('../../shared/api/client', () => ({ apiClient: { post } }))
vi.mock('../../shared/api/auth', () => ({ getToken, getCurrentUserId, isDevModeAuth }))

const { resolveSocketAuth, getDevUserId } = await import('./identity')

describe('getDevUserId', () => {
  beforeEach(() => window.sessionStorage.clear())

  it('is dev-user unless the address names someone', () => {
    expect(getDevUserId('')).toBe('dev-user')
    expect(getDevUserId('?devUser=%20')).toBe('dev-user')
    expect(getDevUserId('?devUser=alice')).toBe('alice')
  })

  it('stays the same person when the canvas rewrites the address', () => {
    expect(getDevUserId('?devUser=alice')).toBe('alice')
    expect(getDevUserId('?cx=1&cy=2')).toBe('alice')
  })
})

describe('resolveSocketAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.sessionStorage.clear()
  })

  it('uses the token the app already holds', async () => {
    getToken.mockReturnValue('jwt')
    getCurrentUserId.mockReturnValue('real-user')
    expect(await resolveSocketAuth()).toEqual({ token: 'jwt', userId: 'real-user' })
    expect(post).not.toHaveBeenCalled()
  })

  it('asks the API for a development token when there is no login', async () => {
    getToken.mockReturnValue(null)
    isDevModeAuth.mockReturnValue(true)
    post.mockResolvedValue({ token: 'dev-jwt', user: { userId: 'dev-user' } })
    expect(await resolveSocketAuth()).toEqual({ token: 'dev-jwt', userId: 'dev-user' })
    expect(post).toHaveBeenCalledWith('/api/auth/login', { userId: 'dev-user' })
  })

  it('refuses outside development without a login', async () => {
    getToken.mockReturnValue(null)
    isDevModeAuth.mockReturnValue(false)
    await expect(resolveSocketAuth()).rejects.toThrow(/Sign in/)
  })
})
