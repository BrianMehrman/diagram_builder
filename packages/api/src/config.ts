/**
 * API Configuration
 *
 * Centralized configuration for API package using Zod for validation
 * Replaces environment.ts with type-safe schema validation
 */

import { z } from 'zod'
import { createModuleLogger } from './logger'

const log = createModuleLogger('config')

/**
 * Configuration schema with validation
 */
const ApiConfigSchema = z.object({
  // Server Configuration
  PORT: z.coerce.number().min(1).max(65535).default(8741),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CORS_ORIGIN: z.string().optional(),

  // Authentication
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters for security'),

  // Neo4j Database
  NEO4J_URI: z.string().default('bolt://localhost:7687'),
  NEO4J_USERNAME: z.string().default('neo4j'),
  NEO4J_PASSWORD: z.string().min(1, 'NEO4J_PASSWORD is required'),

  // Redis Cache
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().default(6379),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_DB: z.coerce.number().default(0),

  // Parser Integration (from Story 6-5)
  PARSER_TEMP_DIR: z.string().optional(),
  MAX_REPO_SIZE_MB: z.coerce.number().default(500),
  MAX_FILE_COUNT: z.coerce.number().default(10000),
  MAX_FILE_SIZE_MB: z.coerce.number().default(10),
  PARSE_TIMEOUT_MS: z.coerce.number().default(300000), // 5 minutes
  /** Imports that run at once; the rest wait, shown as pending */
  IMPORT_CONCURRENCY: z.coerce.number().int().min(1).default(2),
  /**
   * An API process renews this lease on its running imports every third of it. An import
   * whose lease ran out belongs to a process that is gone and is marked failed.
   */
  IMPORT_LEASE_SECONDS: z.coerce.number().int().min(6).default(30),

  // Security
  ENABLE_SECRET_SCANNING: z
    .string()
    .optional()
    .default('true')
    .transform((val) => val.toLowerCase() === 'true')
    .pipe(z.boolean()),
  SECRET_ACTION: z.enum(['warn', 'redact', 'fail']).default('warn'),

  // Logging
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  LOKI_ENABLED: z
    .string()
    .optional()
    .default('false')
    .transform((val) => val.toLowerCase() === 'true')
    .pipe(z.boolean()),
  LOKI_HOST: z.string().default('http://localhost:3100'),

  // OpenTelemetry
  // Not z.coerce.boolean(): that reads the string "false" as true
  OTEL_ENABLED: z
    .string()
    .optional()
    .default('false')
    .transform((val) => val.toLowerCase() === 'true')
    .pipe(z.boolean()),
  /** Port of the Prometheus scrape endpoint for API metrics */
  OTEL_METRICS_PORT: z.coerce.number().int().min(1).max(65535).default(9464),
  OTEL_SERVICE_NAME: z.string().default('diagram-builder-api'),
  OTEL_SERVICE_VERSION: z.string().default('1.0.0'),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().default('http://localhost:4318'),

  // Import sources
  /** Comma-separated Git hosts imports may clone from; empty means github.com, gitlab.com, bitbucket.org */
  ALLOWED_GIT_HOSTS: z.string().optional(),
  /** Comma-separated folders local imports may read from. Empty: none in production, any in development and test */
  LOCAL_IMPORT_ROOTS: z.string().optional(),

  // Reverse proxy
  /** Express `trust proxy`: a hop count (`1`) or address list (`loopback, 10.0.0.0/8`). Unset trusts nobody */
  TRUST_PROXY: z.string().optional(),

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60000), // 1 minute
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(100),
  /** Login attempts per window per address; defaults to 10 in production and 1000 elsewhere */
  AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().optional(),
  RATE_LIMIT_ENABLED: z
    .string()
    .optional()
    .default('true')
    .transform((val) => val.toLowerCase() === 'true')
    .pipe(z.boolean()),
})

export type ApiConfig = z.infer<typeof ApiConfigSchema>

/**
 * Load and validate API configuration from environment variables
 * Fails fast with clear error messages if validation fails
 */
export function loadApiConfig(): ApiConfig {
  const parsed = ApiConfigSchema.safeParse(process.env)

  if (!parsed.success) {
    log.error('API configuration validation failed', { errors: parsed.error.format() })
    process.exit(1)
  }

  return parsed.data
}

/**
 * Singleton configuration instance
 */
let configInstance: ApiConfig | null = null

/**
 * Get API configuration (singleton pattern)
 */
export function getApiConfig(): ApiConfig {
  if (!configInstance) {
    configInstance = loadApiConfig()
  }
  return configInstance
}

/**
 * Reset configuration (useful for testing)
 */
export function resetApiConfig(): void {
  configInstance = null
}

/**
 * Address the metrics endpoint listens on. It follows HOST, like the API itself: a container sets
 * 0.0.0.0 so Prometheus can reach it, a developer's machine stays private. `localhost` becomes
 * 127.0.0.1, because it may resolve to ::1 only. (The exporter's own default is `localhost`.)
 */
export function metricsHost(env: NodeJS.ProcessEnv = process.env): string {
  if (env.HOST) return env.HOST === 'localhost' ? '127.0.0.1' : env.HOST
  return env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1'
}
