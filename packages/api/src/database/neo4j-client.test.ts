import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { disconnectDatabase } from './neo4j-client'
import { closeDriver } from './neo4j-config'

describe('Neo4j Client', () => {
  let originalEnv: NodeJS.ProcessEnv

  beforeEach(() => {
    originalEnv = { ...process.env }
    process.env.NEO4J_URI = 'bolt://localhost:7687'
    process.env.NEO4J_USERNAME = 'neo4j'
    process.env.NEO4J_PASSWORD = 'test-password'
  })

  afterEach(async () => {
    await closeDriver()
    process.env = originalEnv
  })

  describe('disconnectDatabase', () => {
    it('should handle multiple disconnect calls gracefully', async () => {
      await disconnectDatabase()
      await expect(disconnectDatabase()).resolves.not.toThrow()
    })
  })
})
