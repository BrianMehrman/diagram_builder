/**
 * Vitest global setup
 * Sets environment variables before tests run
 */

// Set JWT_SECRET for all tests
process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long-for-testing'

// The live tests (NEO4J_INTEGRATION=1) write to a real database. They must be told which one:
// a default here would be a developer's own database.
if (process.env.NEO4J_INTEGRATION === '1' && !process.env.NEO4J_URI) {
  throw new Error('NEO4J_INTEGRATION=1 needs NEO4J_URI: name a database the tests may write to')
}

// Defaults for the other tests, which mock their services. Values already set are kept.
process.env.NEO4J_URI ??= 'bolt://localhost:7687'
process.env.NEO4J_USERNAME ??= 'neo4j'
process.env.NEO4J_PASSWORD ??= 'password123'

process.env.REDIS_HOST ??= 'localhost'
process.env.REDIS_PORT ??= '6379'
process.env.REDIS_PASSWORD ??= ''
process.env.REDIS_DB ??= '0'
