import { describe, it, expect } from 'vitest'
import { methodsByParent } from './methodIndex'
import { interiorGraph, symbolTier } from './interiorFixtures'

const names = (id: string, graph = interiorGraph) =>
  (methodsByParent(graph).get(id) ?? []).map(({ id: method }) => method)

describe('methodsByParent', () => {
  it('finds the methods in the full graph, which the Symbol tier does not have', () => {
    expect(methodsByParent(symbolTier(interiorGraph)).size).toBe(0)
    expect(names('Single')).toEqual(['Single.only'])
  })

  it('puts public methods first, then protected, then private: the order of the floors', () => {
    expect(names('Trio')).toEqual(['Trio.open', 'Trio.guarded', 'Trio.hidden'])
  })

  it('has nothing for a class without methods', () => {
    expect(methodsByParent(interiorGraph).get('Empty')).toBeUndefined()
  })

  it('is built once for a graph', () => {
    expect(methodsByParent(interiorGraph)).toBe(methodsByParent(interiorGraph))
  })
})
