import { describe, it, expect } from 'vitest'
import { insideMethods, interfaceMethodNames } from './insideMethods'
import { classWithMethods } from './interiorFixtures'
import type { IVMNode } from '../../../shared/types'

const shape = (properties: Record<string, unknown>): IVMNode => ({
  id: 'Shape',
  type: 'interface',
  lod: 4,
  position: { x: 0, y: 0, z: 0 },
  metadata: { label: 'Shape', path: 'a.ts', properties },
})

describe('interfaceMethodNames', () => {
  it('reads the names in their order', () => {
    expect(interfaceMethodNames(shape({ methods: ['area', 'perimeter'] }))).toEqual([
      'area',
      'perimeter',
    ])
  })

  it.each([
    ['missing', {}],
    ['a number', { methods: 3 }],
    ['text', { methods: 'area' }],
    ['an object', { methods: { 0: 'area' } }],
    ['empty', { methods: [] }],
    ['with a number in it', { methods: ['area', 3] }],
    ['with an empty name', { methods: ['area', ''] }],
  ])('gives no names when the list is %s', (_, properties) => {
    expect(interfaceMethodNames(shape(properties))).toEqual([])
  })
})

describe('insideMethods', () => {
  it('gives a class its method nodes, keyed by their ids', () => {
    const [holder, ...nodes] = classWithMethods('A', [{ name: 'run' }, { name: 'stop' }])
    expect(
      insideMethods(holder!, nodes).map(({ key, name, node }) => [key, name, node?.id])
    ).toEqual([
      ['A.run', 'run', 'A.run'],
      ['A.stop', 'stop', 'A.stop'],
    ])
  })

  it('gives an interface one entry for each name, without a node behind it', () => {
    const entries = insideMethods(shape({ methods: ['area', 'perimeter'] }), [])
    expect(entries.map(({ name }) => name)).toEqual(['area', 'perimeter'])
    expect(entries.every(({ node }) => node === undefined)).toBe(true)
  })

  it('keeps an overloaded name as separate entries with different keys', () => {
    const entries = insideMethods(shape({ methods: ['area', 'area', 'area'] }), [])
    expect(entries.map(({ name }) => name)).toEqual(['area', 'area', 'area'])
    expect(new Set(entries.map(({ key }) => key)).size).toBe(3)
  })

  it('gives a class no names, even when it carries a list of them', () => {
    const [holder] = classWithMethods('A', [])
    holder!.metadata.properties = { methods: ['ghost'] }
    expect(insideMethods(holder!, [])).toEqual([])
  })

  it('gives an interface without usable names nothing', () => {
    expect(insideMethods(shape({ methodCount: 3 }), [])).toEqual([])
  })
})
