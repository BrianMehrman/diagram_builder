/**
 * Where REST calls go.
 *
 * Vite bakes `VITE_*` variables into the bundle at build time, so one production build has to
 * work wherever it is served. With no `VITE_API_URL`, a production build calls its own origin
 * (the nginx image forwards `/api` to the API); development keeps the default local API.
 */
interface ApiBaseEnv {
  VITE_API_URL?: string
  DEV: boolean
}

const DEFAULT_DEV_API_URL = 'http://localhost:8741'

export function resolveApiBaseUrl(env: ApiBaseEnv): string {
  const configured = env.VITE_API_URL?.trim()
  if (configured) return configured.replace(/\/+$/, '')
  return env.DEV ? DEFAULT_DEV_API_URL : ''
}
