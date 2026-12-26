/**
 * Redis Cache Utilities
 *
 * Provides high-level caching operations with JSON serialization
 * Default TTL: 5 minutes (300 seconds)
 */

import { getRedisClient } from './redis-config'
import { cacheOperationsTotal } from '../observability/instrumentation'
import { createModuleLogger } from '../logger'

const log = createModuleLogger('redis')

/** Seconds a cached item lives when the caller gives no TTL, and REDIS_TTL is not set */
const FALLBACK_CACHE_TTL = 300

/** REDIS_TTL in seconds: a whole number above zero, else the fallback */
export function readDefaultCacheTtl(value: string | undefined = process.env.REDIS_TTL): number {
  const seconds = Number(value)
  return value !== undefined && Number.isInteger(seconds) && seconds > 0
    ? seconds
    : FALLBACK_CACHE_TTL
}

/**
 * Default TTL for cached items: REDIS_TTL seconds, 5 minutes when it is not set
 */
export const DEFAULT_CACHE_TTL = readDefaultCacheTtl()

/**
 * Retrieve a value from cache and parse as JSON
 *
 * @param key - Cache key
 * @returns Parsed value or null if not found
 */
export async function get<T>(key: string): Promise<T | null> {
  try {
    const redis = getRedisClient()
    const value = await redis.get(key)

    if (!value) {
      cacheOperationsTotal.add(1, { operation: 'get', result: 'miss' })
      return null
    }

    cacheOperationsTotal.add(1, { operation: 'get', result: 'hit' })
    return JSON.parse(value) as T
  } catch (error) {
    log.error('cache get error', {
      key,
      error: error instanceof Error ? error.message : String(error),
    })
    return null
  }
}

/**
 * Store a value in cache with JSON serialization
 *
 * @param key - Cache key
 * @param value - Value to cache (will be JSON stringified)
 * @param ttl - Time to live in seconds (default: 300 = 5 minutes)
 */
export async function set<T>(
  key: string,
  value: T,
  ttl: number = DEFAULT_CACHE_TTL
): Promise<void> {
  try {
    const redis = getRedisClient()
    const serialized = JSON.stringify(value)

    await redis.setex(key, ttl, serialized)
    cacheOperationsTotal.add(1, { operation: 'set', result: 'hit' })
  } catch (error) {
    log.error('cache set error', {
      key,
      error: error instanceof Error ? error.message : String(error),
    })
    throw error
  }
}

/**
 * Invalidate (delete) a single cache key
 *
 * @param key - Cache key to delete
 */
export async function invalidate(key: string): Promise<void> {
  try {
    const redis = getRedisClient()
    await redis.del(key)
    cacheOperationsTotal.add(1, { operation: 'del', result: 'hit' })
  } catch (error) {
    log.error('cache invalidate error', {
      key,
      error: error instanceof Error ? error.message : String(error),
    })
    throw error
  }
}

/**
 * Invalidate all cache keys matching a pattern
 * Uses SCAN to avoid blocking the Redis server
 *
 * @param pattern - Redis pattern (e.g., "diagram-builder:query:*")
 */
export async function invalidatePattern(pattern: string): Promise<void> {
  try {
    const redis = getRedisClient()
    const keys: string[] = []

    // Use SCAN to find all matching keys without blocking
    let cursor = '0'
    do {
      const [nextCursor, matchedKeys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100)

      cursor = nextCursor
      keys.push(...matchedKeys)
    } while (cursor !== '0')

    // Delete all matched keys in a pipeline for efficiency
    if (keys.length > 0) {
      const pipeline = redis.pipeline()
      keys.forEach((key) => pipeline.del(key))
      await pipeline.exec()
    }
  } catch (error) {
    log.error('cache invalidatePattern error', {
      pattern,
      error: error instanceof Error ? error.message : String(error),
    })
    throw error
  }
}
