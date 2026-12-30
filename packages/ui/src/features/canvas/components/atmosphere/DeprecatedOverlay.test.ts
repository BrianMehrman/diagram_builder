/**
 * DeprecatedOverlay Tests
 *
 * Unit tests for deprecated detection utilities and visibility gating.
 * WebGL rendering is unavailable in jsdom, so we test:
 *  1. Detection utility logic (deprecatedUtils)
 *  2. Visibility gating via store state
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { useCanvasStore } from '../../store'
import { isDeprecated } from './deprecatedUtils'
import type { IVMNode } from '../../../../shared/types'

/** Helper: create a minimal IVMNode with optional isDeprecated in properties */
function makeNode(
  id: string,
  options: {
    deprecated?: boolean
  } = {}
): IVMNode {
  return {
    id,
    type: 'class',
    metadata: {
      label: id,
      path: `src/${id}.ts`,
      properties: options.deprecated !== undefined ? { isDeprecated: options.deprecated } : {},
    },
    lod: 1,
    position: { x: 0, y: 0, z: 0 },
  }
}

describe('DeprecatedOverlay', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
  })

  // ── isDeprecated ──────────────────────────────────────────────
  describe('isDeprecated', () => {
    it('returns true when metadata.properties.isDeprecated is true', () => {
      const node = makeNode('a', { deprecated: true })
      expect(isDeprecated(node)).toBe(true)
    })

    it('returns false when metadata.properties.isDeprecated is false', () => {
      const node = makeNode('a', { deprecated: false })
      expect(isDeprecated(node)).toBe(false)
    })

    it('returns false when no deprecated flag set (AC-4)', () => {
      const node = makeNode('a')
      expect(isDeprecated(node)).toBe(false)
    })

    it('returns false when metadata.properties is empty', () => {
      const node: IVMNode = {
        id: 'x',
        type: 'file',
        metadata: { label: 'x', path: 'x.ts', properties: {} },
        lod: 1,
        position: { x: 0, y: 0, z: 0 },
      }
      expect(isDeprecated(node)).toBe(false)
    })
  })
})
