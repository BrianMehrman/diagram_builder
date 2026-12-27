import { describe, it, expect } from 'vitest'
import { hasInterior, interiorStructures } from './interiorStructures'
import { classWithMethods, interiorGraph } from './interiorFixtures'
import { createGraph } from '../skins/conformanceFixtures'
import type { IVMNode } from '../../../shared/types'

const kind = (type: IVMNode['type'], properties: Record<string, unknown> = {}): IVMNode => ({
  id: type,
  type,
  lod: 4,
  position: { x: 0, y: 0, z: 0 },
  metadata: { label: type, path: 'a.ts', properties },
})

describe('hasInterior', () => {
  it('is true for a class, with or without methods', () => {
    expect(hasInterior(kind('class'))).toBe(true)
    expect(hasInterior(kind('class', { isAbstract: true }))).toBe(true)
  })

  it('is true for an interface that has a building of its own, not for a small one', () => {
    expect(hasInterior(kind('interface', { methodCount: 2 }))).toBe(true)
    expect(hasInterior(kind('interface'))).toBe(false)
  })

  it('is false for the rest, and for a library', () => {
    for (const type of ['function', 'variable', 'enum', 'file', 'method'] as const) {
      expect(hasInterior(kind(type))).toBe(false)
    }
    expect(hasInterior(kind('class', { isExternal: true }))).toBe(false)
  })
})

describe('interiorStructures', () => {
  it('holds each class with its methods in the order of the floors', () => {
    const structures = interiorStructures(interiorGraph)
    expect([...structures.keys()].sort()).toEqual(['Empty', 'Remote', 'Single', 'Trio'])
    expect(structures.get('Trio')!.methods.map(({ node }) => node?.id)).toEqual([
      'Trio.open',
      'Trio.guarded',
      'Trio.hidden',
    ])
    expect(structures.get('Empty')!.methods).toEqual([])
  })

  it('gives an interface one entry for each method name, without a node, in the order of the names', () => {
    const shape: IVMNode = {
      ...kind('interface', { methodCount: 3, methods: ['area', 'perimeter', 'area'] }),
      id: 'Shape',
    }
    const graph = createGraph([...interiorGraph.nodes, shape], [])
    const own = interiorStructures(graph).get('Shape')!.methods
    expect(own.map(({ name }) => name)).toEqual(['area', 'perimeter', 'area'])
    expect(own.every(({ node }) => node === undefined)).toBe(true)
    expect(new Set(own.map(({ key }) => key)).size).toBe(3)
  })

  it('gives an interface that has a method count and no names no interior', () => {
    const shape: IVMNode = { ...kind('interface', { methodCount: 3 }), id: 'Shape' }
    const graph = createGraph([...interiorGraph.nodes, shape], [])
    expect(interiorStructures(graph).has('Shape')).toBe(false)
    expect(interiorStructures(graph).has('Empty')).toBe(true)
  })

  it('keeps the interior when the count and the number of names differ', () => {
    const shape: IVMNode = {
      ...kind('interface', { methodCount: 5, methods: ['a', 'b'] }),
      id: 'Shape',
    }
    const graph = createGraph([...interiorGraph.nodes, shape], [])
    expect(interiorStructures(graph).get('Shape')!.methods).toHaveLength(2)
  })

  it('is built once for a graph', () => {
    const graph = createGraph(classWithMethods('A', [{ name: 'm' }]), [])
    expect(interiorStructures(graph)).toBe(interiorStructures(graph))
  })
})
