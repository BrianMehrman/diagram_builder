/**
 * skyEdgeUtils Tests
 *
 * After Story 11-9 reclassification:
 * - Only 'calls' (and future 'composes') are overhead/sky edges.
 * - 'imports', 'depends_on', 'inherits' moved to underground layer.
 */
import { describe, it, expect } from 'vitest'
import {
  getSkyEdgeHeight,
  getSkyEdgeColor,
  isSkyEdgeVisible,
  isSkyEdgeDashed,
} from './skyEdgeUtils'
import type { IVMEdge } from '../../../shared/types'

type EdgeType = IVMEdge['type']

describe('skyEdgeUtils', () => {
  // ── getSkyEdgeHeight ───────────────────────────────────────────
  describe('getSkyEdgeHeight', () => {
    it('returns 40 for "calls" (method call arc height)', () => {
      expect(getSkyEdgeHeight('calls')).toBe(40)
    })

    it.each<EdgeType>(['imports', 'depends_on', 'inherits', 'contains'])(
      'returns 0 for "%s" (not a sky edge)',
      (edgeType) => {
        expect(getSkyEdgeHeight(edgeType)).toBe(0)
      }
    )
  })

  // ── getSkyEdgeColor ────────────────────────────────────────────
  describe('getSkyEdgeColor', () => {
    it('returns green for "calls"', () => {
      expect(getSkyEdgeColor('calls')).toBe('#34d399')
    })

    it.each<EdgeType>(['imports', 'depends_on', 'inherits', 'contains'])(
      'returns fallback gray for "%s" (not a sky edge)',
      (edgeType) => {
        expect(getSkyEdgeColor(edgeType)).toBe('#6b7280')
      }
    )
  })

  // ── isSkyEdgeVisible ──────────────────────────────────────────
  describe('isSkyEdgeVisible', () => {
    it('returns false when lodLevel < 2', () => {
      expect(isSkyEdgeVisible('calls', 1)).toBe(false)
      expect(isSkyEdgeVisible('calls', 0)).toBe(false)
    })

    it.each<EdgeType>(['imports', 'depends_on', 'inherits', 'contains'])(
      'returns false for "%s": it is not a sky edge',
      (edgeType) => {
        expect(isSkyEdgeVisible(edgeType, 3)).toBe(false)
      }
    )

    it('returns true for "calls" at LOD 2+', () => {
      expect(isSkyEdgeVisible('calls', 2)).toBe(true)
      expect(isSkyEdgeVisible('calls', 3)).toBe(true)
    })
  })

  // ── isSkyEdgeDashed ───────────────────────────────────────────
  describe('isSkyEdgeDashed', () => {
    it('returns false for all edge types (dashes removed — inherits is now underground)', () => {
      const allTypes: EdgeType[] = ['imports', 'depends_on', 'calls', 'inherits', 'contains']
      for (const t of allTypes) {
        expect(isSkyEdgeDashed(t)).toBe(false)
      }
    })
  })
})
