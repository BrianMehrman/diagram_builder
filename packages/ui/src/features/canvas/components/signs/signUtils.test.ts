/**
 * Sign Selection & Visibility Utilities Tests
 */

import { describe, it, expect } from 'vitest'
import { getSignType, getSignVisibility } from './signUtils'
import type { IVMNode } from '../../../../shared/types'

function makeNode(type: IVMNode['type'], properties: Record<string, unknown> = {}): IVMNode {
  return {
    id: 'test-1',
    type,
    metadata: { label: 'TestNode', path: 'test.ts', properties },
    lod: 1,
    position: { x: 0, y: 0, z: 0 },
  }
}

describe('getSignType', () => {
  describe('priority 1: deprecated', () => {
    it('returns construction for deprecated nodes', () => {
      const node = makeNode('class', { isDeprecated: true })
      expect(getSignType(node)).toBe('construction')
    })

    it('deprecated takes priority over exported', () => {
      const node = makeNode('class', { isDeprecated: true, isExported: true })
      expect(getSignType(node)).toBe('construction')
    })

    it('deprecated takes priority over visibility', () => {
      const node = makeNode('class', { isDeprecated: true, visibility: 'public' })
      expect(getSignType(node)).toBe('construction')
    })
  })

  describe('priority 2: exported', () => {
    it('returns marquee for exported nodes', () => {
      const node = makeNode('function', { isExported: true })
      expect(getSignType(node)).toBe('marquee')
    })

    it('exported takes priority over visibility', () => {
      const node = makeNode('function', { isExported: true, visibility: 'public' })
      expect(getSignType(node)).toBe('marquee')
    })

    it('exported takes priority over node type', () => {
      const node = makeNode('variable', { isExported: true })
      expect(getSignType(node)).toBe('marquee')
    })
  })

  describe('priority 3-4: access visibility', () => {
    it('returns brass for private visibility', () => {
      const node = makeNode('function', { visibility: 'private' })
      expect(getSignType(node)).toBe('brass')
    })

    it('returns neon for public visibility', () => {
      const node = makeNode('function', { visibility: 'public' })
      expect(getSignType(node)).toBe('neon')
    })

    it('visibility takes priority over node type', () => {
      const node = makeNode('class', { visibility: 'public' })
      expect(getSignType(node)).toBe('neon')
    })
  })

  describe('priority 5-7: node type based', () => {
    it('returns hanging for class nodes', () => {
      const node = makeNode('class')
      expect(getSignType(node)).toBe('hanging')
    })

    it('returns hanging for abstract class nodes (isAbstract: true)', () => {
      const node = makeNode('class', { isAbstract: true })
      expect(getSignType(node)).toBe('hanging')
    })

    it('returns highway for file nodes', () => {
      const node = makeNode('file')
      expect(getSignType(node)).toBe('highway')
    })

    it('returns labelTape for variable nodes', () => {
      const node = makeNode('variable')
      expect(getSignType(node)).toBe('labelTape')
    })
  })

  describe('fallback', () => {
    it('returns highway for function nodes without metadata', () => {
      const node = makeNode('function')
      expect(getSignType(node)).toBe('highway')
    })

    it('returns highway for method nodes without metadata', () => {
      const node = makeNode('method')
      expect(getSignType(node)).toBe('highway')
    })

    it('returns highway for interface nodes without metadata', () => {
      const node = makeNode('interface')
      expect(getSignType(node)).toBe('highway')
    })

    it('returns highway for enum nodes without metadata', () => {
      const node = makeNode('enum')
      expect(getSignType(node)).toBe('highway')
    })
  })
})

describe('getSignVisibility', () => {
  it.each([
    [-1, []],
    [0, []],
    [1, ['highway']],
    [2, ['highway', 'hanging', 'neon', 'marquee']],
    [3, ['highway', 'hanging', 'neon', 'marquee', 'brass', 'labelTape']],
    [4, ['highway', 'hanging', 'neon', 'marquee', 'brass', 'labelTape', 'construction']],
    [5, ['highway', 'hanging', 'neon', 'marquee', 'brass', 'labelTape', 'construction']],
  ])('at LOD %i shows %j', (lod, shown) => {
    const all = [
      'highway',
      'hanging',
      'neon',
      'marquee',
      'brass',
      'labelTape',
      'construction',
    ] as const
    expect(all.filter((sign) => getSignVisibility(sign, lod))).toEqual(shown)
  })
})
