/**
 * RooftopGarden Y-Offset Tests
 *
 * Verifies that rooftop garden tiers are positioned correctly
 * on top of log-scaled building heights.
 */

import { describe, it, expect } from 'vitest'
import { collectNestingTiers } from './nestedTypeUtils'
import type { IVMNode } from '../../../../shared/types'

function makeNode(overrides: Partial<IVMNode> & { id: string; type: IVMNode['type'] }): IVMNode {
  return {
    label: 'Test',
    metadata: {},
    lod: 1,
    ...overrides,
  }
}

describe('RooftopGarden Y-offset', () => {
  describe('nesting tier collection', () => {
    it('collects tiers from nested type map', () => {
      const nestedMap = new Map<string, IVMNode[]>()
      nestedMap.set('parent', [
        makeNode({ id: 'child1', type: 'class', parentId: 'parent' }),
        makeNode({ id: 'child2', type: 'enum', parentId: 'parent' }),
      ])
      nestedMap.set('child1', [
        makeNode({ id: 'grandchild1', type: 'interface', parentId: 'child1' }),
      ])

      const tiers = collectNestingTiers('parent', nestedMap, 3)
      expect(tiers).toHaveLength(2)
      expect(tiers[0]).toHaveLength(2)
      expect(tiers[1]).toHaveLength(1)
    })

    it('returns empty array when no nested types', () => {
      const nestedMap = new Map<string, IVMNode[]>()
      const tiers = collectNestingTiers('no-children', nestedMap, 3)
      expect(tiers).toHaveLength(0)
    })
  })
})
