/**
 * Who the collaboration socket signs in as
 *
 * The server only accepts a JWT on the socket. With a real login the token is the one the app
 * already holds. In development there is no login, and the REST API treats every request as
 * `dev-user`; the socket then asks the API (outside production only) for a token for a
 * development identity. That identity is `dev-user`, or the name in the `?devUser=` address
 * parameter, which lets two browsers join the same session as two different people.
 */

import { apiClient } from '../../shared/api/client'
import { getToken, getCurrentUserId, isDevModeAuth } from '../../shared/api/auth'

export interface SocketAuth {
  token: string
  userId: string
}

interface LoginResponse {
  token: string
  user: { userId: string }
}

/** The development identity for this browser tab */
export function getDevUserId(search: string = window.location.search): string {
  const requested = new URLSearchParams(search).get('devUser')?.trim()
  return requested ? requested : 'dev-user'
}

export async function resolveSocketAuth(): Promise<SocketAuth> {
  const token = getToken()
  if (token) {
    const userId = getCurrentUserId()
    if (!userId) throw new Error('Your sign-in could not be read. Sign in again.')
    return { token, userId }
  }

  if (!isDevModeAuth()) {
    throw new Error('Sign in to join a collaboration session')
  }

  const response = await apiClient.post<LoginResponse>('/api/auth/login', {
    userId: getDevUserId(),
  })
  return { token: response.token, userId: response.user.userId }
}
