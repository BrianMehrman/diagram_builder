/**
 * ConstructionCrane Tests
 *
 * Unit tests for crane threshold utilities and visibility gating.
 * WebGL rendering is unavailable in jsdom, so we test:
 *  1. Threshold utility logic (craneUtils)
 *  2. Visibility gating via store state
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { useCanvasStore } from '../../store'
import { getChangeCount, computeCraneThreshold, shouldShowCrane } from './craneUtils'
import type { IVMNode } from '../../../../shared/types'

/** Helper: create a minimal IVMNode with optional changeCount in metadata.properties */
function makeNode(id: string, changeCount?: number): IVMNode {
  return {
    id,
    type: 'class',
    metadata: {
      label: id,
      path: `src/${id}.ts`,
      properties: changeCount !== undefined ? { changeCount } : {},
    },
    lod: 1,
    position: { x: 0, y: 0, z: 0 },
  }
}

describe('ConstructionCrane', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
  })

  // ── getChangeCount ──────────────────────────────────────────────
  describe('getChangeCount', () => {
    it('returns changeCount from metadata.properties', () => {
      const node = makeNode('a', 42)
      expect(getChangeCount(node)).toBe(42)
    })

    it('returns 0 when metadata has no changeCount (AC-4)', () => {
      const node = makeNode('a')
      expect(getChangeCount(node)).toBe(0)
    })

    it('returns 0 when metadata.properties is empty', () => {
      const node: IVMNode = {
        id: 'x',
        type: 'file',
        metadata: { label: 'x', path: 'x.ts', properties: {} },
        lod: 1,
        position: { x: 0, y: 0, z: 0 },
      }
      expect(getChangeCount(node)).toBe(0)
    })
  })

  // ── computeCraneThreshold ───────────────────────────────────────
  describe('computeCraneThreshold', () => {
    it('returns top 10% cutoff correctly', () => {
      // 10 nodes with counts 1..10 — top 10% = the node with count 10
      const nodes = Array.from({ length: 10 }, (_, i) => makeNode(`n${i}`, i + 1))
      const threshold = computeCraneThreshold(nodes)
      expect(threshold).toBe(10)
    })

    it('returns correct threshold for 20 nodes', () => {
      // 20 nodes: counts 1..20 — top 10% = 2 nodes (counts 19, 20)
      const nodes = Array.from({ length: 20 }, (_, i) => makeNode(`n${i}`, i + 1))
      const threshold = computeCraneThreshold(nodes)
      expect(threshold).toBe(19)
    })

    it('returns Infinity when no change data present (AC-4)', () => {
      const nodes = [makeNode('a'), makeNode('b'), makeNode('c')]
      expect(computeCraneThreshold(nodes)).toBe(Infinity)
    })

    it('returns Infinity for empty node array', () => {
      expect(computeCraneThreshold([])).toBe(Infinity)
    })

    it('handles single node with change data', () => {
      const nodes = [makeNode('a', 5)]
      expect(computeCraneThreshold(nodes)).toBe(5)
    })

    it('ignores nodes with zero change count', () => {
      const nodes = [makeNode('a', 0), makeNode('b', 0)]
      expect(computeCraneThreshold(nodes)).toBe(Infinity)
    })
  })

  // ── shouldShowCrane ─────────────────────────────────────────────
  describe('shouldShowCrane', () => {
    it('returns true for nodes above threshold', () => {
      const node = makeNode('a', 15)
      expect(shouldShowCrane(node, 10)).toBe(true)
    })

    it('returns true for nodes equal to threshold', () => {
      const node = makeNode('a', 10)
      expect(shouldShowCrane(node, 10)).toBe(true)
    })

    it('returns false for nodes below threshold', () => {
      const node = makeNode('a', 5)
      expect(shouldShowCrane(node, 10)).toBe(false)
    })

    it('returns false when threshold is Infinity', () => {
      const node = makeNode('a', 100)
      expect(shouldShowCrane(node, Infinity)).toBe(false)
    })
  })
})
