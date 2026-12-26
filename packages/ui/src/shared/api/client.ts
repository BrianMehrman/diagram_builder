/**
 * API Client
 *
 * Centralized API client with authentication and error handling
 */

import { createApiClient } from '../utils/api-client'
import { getToken } from './auth'
import { resolveApiBaseUrl } from './baseUrl'

/**
 * API base URL: VITE_API_URL, else the local API in development, else the page's own origin
 */
const API_BASE_URL = resolveApiBaseUrl(import.meta.env)

/**
 * Main API client instance
 */
export const apiClient = createApiClient({
  baseUrl: API_BASE_URL,
  getToken,
})

/**
 * Re-export API client error
 */
export { ApiClientError } from '../utils/api-client'
