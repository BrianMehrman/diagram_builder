import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { validateEnvironment } from './environment'

describe('validateEnvironment', () => {
  let originalEnv: NodeJS.ProcessEnv

  beforeEach(() => {
    originalEnv = { ...process.env }
  })

  afterEach(() => {
    process.env = originalEnv
  })

  it('should return default values when no env vars set', () => {
    delete process.env.PORT
    delete process.env.NODE_ENV
    delete process.env.CORS_ORIGIN
    process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long'

    const config = validateEnvironment()

    expect(config.PORT).toBe(8741)
    expect(config.NODE_ENV).toBe('development')
    expect(config.CORS_ORIGIN).toBeUndefined()
    expect(config.JWT_SECRET).toBe('test-secret-key-at-least-32-characters-long')
  })

  it('should parse PORT from environment', () => {
    process.env.PORT = '8080'
    process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long'

    const config = validateEnvironment()

    expect(config.PORT).toBe(8080)
  })

  describe('HOST', () => {
    beforeEach(() => {
      delete process.env.HOST
      process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long'
    })

    it.each(['development', 'test', 'staging', undefined])(
      'should accept connections from this machine only when NODE_ENV is %s',
      (nodeEnv) => {
        if (nodeEnv === undefined) delete process.env.NODE_ENV
        else process.env.NODE_ENV = nodeEnv

        expect(validateEnvironment().HOST).toBe('127.0.0.1')
      }
    )

    it('should accept connections from every network in production', () => {
      process.env.NODE_ENV = 'production'
      process.env.NEO4J_PASSWORD = 'a-real-database-password'
      process.env.TEST_USER_EMAIL = 'ops@example.com'
      process.env.TEST_USER_PASSWORD = 'a-long-production-password'

      expect(validateEnvironment().HOST).toBeUndefined()
    })

    it('should use HOST when it is set', () => {
      process.env.NODE_ENV = 'development'
      process.env.HOST = '0.0.0.0'

      expect(validateEnvironment().HOST).toBe('0.0.0.0')
    })
  })

  it('should accept production NODE_ENV', () => {
    process.env.NODE_ENV = 'production'
    process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long'
    process.env.NEO4J_PASSWORD = 'a-real-database-password'
    process.env.TEST_USER_EMAIL = 'ops@example.com'
    process.env.TEST_USER_PASSWORD = 'a-long-production-password'

    const config = validateEnvironment()

    expect(config.NODE_ENV).toBe('production')
  })

  it('should accept test NODE_ENV', () => {
    process.env.NODE_ENV = 'test'
    process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long'

    const config = validateEnvironment()

    expect(config.NODE_ENV).toBe('test')
  })

  it('should parse CORS_ORIGIN from environment', () => {
    process.env.CORS_ORIGIN = 'http://localhost:5173,http://example.com'
    process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long'

    const config = validateEnvironment()

    expect(config.CORS_ORIGIN).toBe('http://localhost:5173,http://example.com')
  })

  it('should throw error for invalid PORT (non-numeric)', () => {
    process.env.PORT = 'invalid'
    process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long'

    expect(() => validateEnvironment()).toThrow('Invalid PORT')
  })

  it('should throw error for PORT out of range (too low)', () => {
    process.env.PORT = '0'
    process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long'

    expect(() => validateEnvironment()).toThrow('Invalid PORT')
  })

  it('should throw error for PORT out of range (too high)', () => {
    process.env.PORT = '99999'
    process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long'

    expect(() => validateEnvironment()).toThrow('Invalid PORT')
  })

  it('should warn and default to development for non-standard NODE_ENV', () => {
    process.env.NODE_ENV = 'staging'
    process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long'

    const config = validateEnvironment()

    // Should fallback to development
    expect(config.NODE_ENV).toBe('development')
  })

  it('should throw error when JWT_SECRET is missing', () => {
    delete process.env.JWT_SECRET

    expect(() => validateEnvironment()).toThrow('JWT_SECRET environment variable is required')
  })

  it('should accept JWT_SECRET from environment', () => {
    process.env.JWT_SECRET = 'my-super-secret-jwt-key-with-at-least-32-chars'

    const config = validateEnvironment()

    expect(config.JWT_SECRET).toBe('my-super-secret-jwt-key-with-at-least-32-chars')
  })

  it('should warn when JWT_SECRET is less than 32 characters', () => {
    process.env.JWT_SECRET = 'short-key'

    // The validation should still pass, just emit a warning
    const config = validateEnvironment()

    expect(config.JWT_SECRET).toBe('short-key')
  })

  describe('production credentials', () => {
    beforeEach(() => {
      process.env.NODE_ENV = 'production'
      process.env.JWT_SECRET = 'a-production-secret-of-at-least-32-characters'
      process.env.NEO4J_PASSWORD = 'pw'
      process.env.TEST_USER_EMAIL = 'ops@example.com'
      process.env.TEST_USER_PASSWORD = 'a-long-production-password'
    })

    it('starts when everything is set', () => {
      expect(validateEnvironment().NODE_ENV).toBe('production')
    })

    it('names every missing setting instead of using built-in defaults', () => {
      delete process.env.TEST_USER_EMAIL
      delete process.env.TEST_USER_PASSWORD
      delete process.env.JWT_SECRET
      expect(() => validateEnvironment()).toThrow(/TEST_USER_EMAIL.*TEST_USER_PASSWORD|JWT_SECRET/s)
      try {
        validateEnvironment()
      } catch (error) {
        const message = (error as Error).message
        expect(message).toContain('JWT_SECRET')
        expect(message).toContain('TEST_USER_EMAIL')
        expect(message).toContain('TEST_USER_PASSWORD')
      }
    })

    it('rejects a JWT_SECRET shorter than 32 characters', () => {
      process.env.JWT_SECRET = 'too-short'
      expect(() => validateEnvironment()).toThrow(/JWT_SECRET must be at least 32 characters/)
    })

    it('rejects the built-in default password', () => {
      process.env.TEST_USER_PASSWORD = 'testpassword123'
      expect(() => validateEnvironment()).toThrow(/TEST_USER_PASSWORD/)
    })

    it.each([
      'your-secret-key-change-this-in-production',
      'changeme-changeme-changeme-changeme-changeme',
      'replace-me-with-a-real-secret-of-32-chars-or-more',
    ])('rejects the placeholder JWT_SECRET %s', (secret) => {
      process.env.JWT_SECRET = secret
      expect(() => validateEnvironment()).toThrow(/JWT_SECRET is a placeholder/)
    })

    it.each(['password123', 'changeme', 'neo4j', 'your-neo4j-password-here'])(
      'rejects the well-known NEO4J_PASSWORD %s',
      (password) => {
        process.env.NEO4J_PASSWORD = password
        expect(() => validateEnvironment()).toThrow(/NEO4J_PASSWORD is a well-known/)
      }
    )

    it('names every placeholder at once', () => {
      process.env.JWT_SECRET = 'your-secret-key-change-this-in-production'
      process.env.NEO4J_PASSWORD = 'password123'
      expect(() => validateEnvironment()).toThrow(/JWT_SECRET.*NEO4J_PASSWORD/s)
    })

    it('accepts the same values outside production', () => {
      process.env.NODE_ENV = 'development'
      process.env.JWT_SECRET = 'your-secret-key-change-this-in-production'
      process.env.NEO4J_PASSWORD = 'password123'
      expect(() => validateEnvironment()).not.toThrow()
    })

    it('does not require the test account outside production', () => {
      process.env.NODE_ENV = 'development'
      delete process.env.TEST_USER_EMAIL
      delete process.env.TEST_USER_PASSWORD
      expect(() => validateEnvironment()).not.toThrow()
    })
  })
})
