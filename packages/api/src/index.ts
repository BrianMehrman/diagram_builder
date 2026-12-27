import express from 'express'
import { loggerMiddleware, requestLogger } from './middleware/logger'
import { corsMiddleware } from './middleware/cors-config'
import { errorHandler } from './middleware/error-handler'
import { authRouter } from './routes/auth'
import { graphRouter } from './routes/graph'
import { viewpointsRouter } from './routes/viewpoints'
import { exportRouter } from './routes/export'
import { workspacesRouter } from './routes/workspaces'
import { logsRouter } from './routes/logs'
import { getApiConfig } from './config'
import {
  createApiRateLimiter,
  createLoginRateLimiter,
  parseTrustProxy,
  resolveRateLimits,
} from './middleware/rate-limit'

const app = express()
const config = getApiConfig()
const rateLimits = resolveRateLimits(config)

// Behind nginx or an ingress, requests arrive from the proxy. Trust it only as far as configured,
// so clients cannot pick the address the rate limit sees.
app.set('trust proxy', parseTrustProxy(config.TRUST_PROXY))

// Middleware stack (order matters!)
app.use(loggerMiddleware) // 1. Morgan logging first
app.use(requestLogger) // 2. Structured Winston request logger
app.use(corsMiddleware) // 3. CORS
// A city of thousands of files is larger than the default limit of 100 KB
app.use('/api/graph/:repoId/placement', express.json({ limit: '1mb' }))
app.use(express.json()) // 4. Body parsing

// Rate limits: stricter on login, then every /api route
app.use('/api/auth/login', createLoginRateLimiter(rateLimits))
app.use('/api', createApiRateLimiter(rateLimits))

// Health check endpoint
app.get('/health', (_req, res) => {
  res.json({ status: 'healthy' })
})

// Authentication routes
app.use('/api/auth', authRouter)

// Graph query routes
app.use('/api/graph', graphRouter)

// Viewpoint management routes
app.use('/api/viewpoints', viewpointsRouter)

// Export routes
app.use('/api/export', exportRouter)

// Workspace routes
app.use('/api/workspaces', workspacesRouter)

// UI log endpoint (no auth — must capture errors before auth state is established)
app.use('/api/logs', logsRouter)

// Error handling middleware (MUST be last)
app.use(errorHandler)

export default app
