/**
 * IVM Types Tests
 */

import { describe, it, expect } from 'vitest'
import { LOD_DESCRIPTIONS } from './types.js'
import type { LODLevel } from './types.js'

describe('IVM Types', () => {
  describe('Constants', () => {
    it('should have LOD descriptions for all levels', () => {
      const levels: LODLevel[] = [0, 1, 2, 3, 4, 5]
      for (const level of levels) {
        expect(LOD_DESCRIPTIONS[level]).toBeDefined()
        expect(typeof LOD_DESCRIPTIONS[level]).toBe('string')
        expect(LOD_DESCRIPTIONS[level].length).toBeGreaterThan(0)
      }
    })
  })
})
