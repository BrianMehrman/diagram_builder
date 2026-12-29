import express from 'express'
import { loggerMiddleware, requestLogger } from './middleware/logger'
import { corsMiddleware } from './middleware/cors-config'
import { authenticate } from './middleware/auth'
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

// 4. Rate limits first, so that nobody can make the server read bodies without limit:
// stricter on login, then every /api route. They do not read the body.
app.use('/api/auth/login', createLoginRateLimiter(rateLimits))
app.use('/api', createApiRateLimiter(rateLimits))

// 5. Body parsing. A city of thousands of files is larger than the default limit of 100 KB, but
// only a signed-in caller gets to send one. The default parser skips a body already read.
app.put('/api/graph/:repoId/placement', authenticate, express.json({ limit: '1mb' }))
app.use(express.json())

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
