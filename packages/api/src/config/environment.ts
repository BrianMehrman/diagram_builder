/**
 * Environment configuration and validation
 *
 * Validates required environment variables on server startup
 * Provides default values where appropriate
 */

import { createModuleLogger } from '../logger'
import { tokenExpiration } from '../auth/jwt'

const log = createModuleLogger('config')

export interface EnvironmentConfig {
  PORT: number
  /** Address to listen on; undefined means every network interface */
  HOST: string | undefined
  NODE_ENV: 'development' | 'production' | 'test'
  CORS_ORIGIN: string | undefined
  JWT_SECRET: string
  NEO4J_URI: string
  NEO4J_USERNAME: string
  NEO4J_PASSWORD: string
  REDIS_HOST: string
  REDIS_PORT: number
  REDIS_PASSWORD: string | undefined
  REDIS_DB: number
}

/**
 * Validate and load environment configuration
 * Fails fast if required variables are missing
 */
export function validateEnvironment(): EnvironmentConfig {
  const config: EnvironmentConfig = {
    PORT: parseInt(process.env.PORT || '8741', 10),
    HOST: process.env.HOST || undefined,
    NODE_ENV: (process.env.NODE_ENV as EnvironmentConfig['NODE_ENV']) || 'development',
    CORS_ORIGIN: process.env.CORS_ORIGIN,
    JWT_SECRET: process.env.JWT_SECRET || '',
    NEO4J_URI: process.env.NEO4J_URI || 'bolt://localhost:7687',
    NEO4J_USERNAME: process.env.NEO4J_USERNAME || 'neo4j',
    NEO4J_PASSWORD: process.env.NEO4J_PASSWORD || '',
    REDIS_HOST: process.env.REDIS_HOST || 'localhost',
    REDIS_PORT: parseInt(process.env.REDIS_PORT || '6379', 10),
    REDIS_PASSWORD: process.env.REDIS_PASSWORD || undefined,
    REDIS_DB: parseInt(process.env.REDIS_DB || '0', 10),
  }

  // Validate PORT
  if (isNaN(config.PORT) || config.PORT < 1 || config.PORT > 65535) {
    throw new Error(`Invalid PORT: ${process.env.PORT}. Must be a number between 1 and 65535.`)
  }

  // Validate NODE_ENV
  if (!['development', 'production', 'test'].includes(config.NODE_ENV)) {
    log.warn('NODE_ENV is not standard, defaulting to development', { nodeEnv: config.NODE_ENV })
    config.NODE_ENV = 'development'
  }

  // Development accepts requests without a login, so keep it off the network
  if (!config.HOST && config.NODE_ENV !== 'production') {
    config.HOST = '127.0.0.1'
  }

  if (config.NODE_ENV === 'production') {
    assertProductionSecrets(config)
  }

  // Fail at start-up, not at the first login, when JWT_EXPIRES_IN is unusable
  tokenExpiration()

  // Validate JWT_SECRET
  if (!config.JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is required')
  }

  if (config.JWT_SECRET.length < 32) {
    log.warn('JWT_SECRET is shorter than 32 characters')
  }

  // Validate Neo4j configuration
  if (!config.NEO4J_PASSWORD) {
    throw new Error('NEO4J_PASSWORD environment variable is required')
  }

  if (!config.NEO4J_URI) {
    throw new Error('NEO4J_URI environment variable is required')
  }

  if (!config.NEO4J_USERNAME) {
    throw new Error('NEO4J_USERNAME environment variable is required')
  }

  return config
}

/** The built-in development password; it must never be the production one */
const DEFAULT_TEST_PASSWORD = 'testpassword123'

/** Values copied from .env.example, the Helm chart or the README: public, so never secret */
const PLACEHOLDER =
  /change[-_ ]?(this|me)|replace[-_ ]?(this|me)|your[-_ ]?(secret|jwt|neo4j)|placeholder/i
const KNOWN_DATABASE_PASSWORDS = new Set(['password', 'password123', 'neo4j', 'testpassword123'])

/**
 * Production must be given its secrets. Nothing falls back to a built-in default, so a missing
 * value stops the server at startup with a message that names it.
 */
function assertProductionSecrets(config: EnvironmentConfig): void {
  const problems: string[] = []

  if (config.JWT_SECRET.length < 32) {
    problems.push(
      config.JWT_SECRET ? 'JWT_SECRET must be at least 32 characters' : 'JWT_SECRET is not set'
    )
  }
  if (config.JWT_SECRET.length >= 32 && PLACEHOLDER.test(config.JWT_SECRET)) {
    problems.push('JWT_SECRET is a placeholder from an example file; generate a random one')
  }
  if (
    config.NEO4J_PASSWORD &&
    (KNOWN_DATABASE_PASSWORDS.has(config.NEO4J_PASSWORD.toLowerCase()) ||
      PLACEHOLDER.test(config.NEO4J_PASSWORD))
  ) {
    problems.push('NEO4J_PASSWORD is a well-known example password; set your own')
  }
  if (!process.env.TEST_USER_EMAIL) {
    problems.push('TEST_USER_EMAIL is not set')
  }
  if (!process.env.TEST_USER_PASSWORD) {
    problems.push('TEST_USER_PASSWORD is not set')
  } else if (process.env.TEST_USER_PASSWORD === DEFAULT_TEST_PASSWORD) {
    problems.push('TEST_USER_PASSWORD must not be the built-in development password')
  }

  if (problems.length > 0) {
    throw new Error(`Cannot start in production: ${problems.join('; ')}`)
  }
}
