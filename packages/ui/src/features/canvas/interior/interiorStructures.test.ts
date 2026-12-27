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
    expect(structures.get('Trio')!.methods.map(({ id }) => id)).toEqual([
      'Trio.open',
      'Trio.guarded',
      'Trio.hidden',
    ])
    expect(structures.get('Empty')!.methods).toEqual([])
  })

  it('is built once for a graph', () => {
    const graph = createGraph(classWithMethods('A', [{ name: 'm' }]), [])
    expect(interiorStructures(graph)).toBe(interiorStructures(graph))
  })
})
