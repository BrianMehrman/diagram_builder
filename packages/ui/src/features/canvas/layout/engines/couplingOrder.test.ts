import { describe, expect, it } from 'vitest'
import type { IVMEdge } from '../../../../shared/types'
import { createRepoGraph } from '../testing/repoGraph'
import { buildCoupling, orderByCoupling, type Coupling } from './couplingOrder'

const A = 'file:/repo/src/a.ts'
const B = 'file:/repo/src/b.ts'
const FN_A = 'function:/repo/src/a.ts:fn0'
const FN_B = 'function:/repo/src/b.ts:fn0'

/** How strongly a.ts and b.ts are coupled by these edges; checks that both directions agree */
function weight(...edges: Array<[string, string, IVMEdge['type'], Record<string, number>?]>) {
  const graph = createRepoGraph({ files: { 'src/a.ts': 2, 'src/b.ts': 1 } })
  graph.edges = edges.map(([source, target, type, breakdown]) => ({
    id: `${source}-${type}-${target}`,
    source,
    target,
    type,
    lod: graph.nodes[0]?.lod ?? 4,
    metadata: breakdown ? { properties: { breakdown } } : {},
  }))
  const coupling = buildCoupling(graph)
  const there = coupling.get('src/a.ts')?.get('src/b.ts')
  expect(coupling.get('src/b.ts')?.get('src/a.ts')).toBe(there)
  return there
}

describe('buildCoupling', () => {
  it('counts imports and calls, in both directions', () => {
    expect(weight([A, B, 'imports'], [FN_B, FN_A, 'calls'])).toBe(2)
  })

  it('reads the counts of a combined edge, whatever its type', () => {
    expect(weight([A, B, 'calls', { imports: 1, calls: 3 }])).toBe(4)
    expect(weight([A, B, 'extends', { extends: 2, calls: 1 }])).toBe(1)
  })

  it('ignores edges inside one file and other kinds of edges', () => {
    expect(
      weight([A, FN_A, 'calls'], [A, B, 'extends'], [A, B, 'calls', { extends: 1 }])
    ).toBeUndefined()
  })
})

const couple = (pairs: Array<[string, string]>): Coupling => {
  const coupling = new Map<string, Map<string, number>>()
  for (const [a, b] of [...pairs, ...pairs.map(([a, b]): [string, string] => [b, a])]) {
    coupling.set(a, (coupling.get(a) ?? new Map<string, number>()).set(b, 1))
  }
  return coupling
}
const names = (count: number) =>
  Array.from({ length: count }, (_, i) => `f${String(i).padStart(4, '0')}`)
const pairsAt = (keys: string[], step: number) =>
  keys.slice(step).map((key, i): [string, string] => [keys[i] ?? '', key])

describe('orderByCoupling', () => {
  it('returns path order when nothing is coupled', () => {
    expect(orderByCoupling(['b', 'c', 'a'], new Map())).toEqual(['a', 'b', 'c'])
  })

  it('brings coupled files together, and keeps every file once', () => {
    const keys = names(24)
    const pairs = pairsAt(keys, 12)
    const distance = (order: string[]) =>
      pairs.reduce((sum, [a, b]) => sum + Math.abs(order.indexOf(a) - order.indexOf(b)), 0)

    const order = orderByCoupling(keys, couple(pairs))
    expect([...order].sort()).toEqual(keys)
    expect(distance(order)).toBeLessThanOrEqual(0.8 * distance(keys))
  })

  it('gives the same order for shuffled keys', () => {
    const keys = names(40)
    const coupling = couple(pairsAt(keys, 9))
    const shuffled = keys.map((_, i) => keys[(i * 7) % 40] ?? '')
    expect(orderByCoupling(shuffled, coupling)).toEqual(orderByCoupling(keys, coupling))
  })

  it('orders 2,000 files in one folder in under a second', () => {
    const keys = names(2000)
    const coupling = couple([...pairsAt(keys, 30), ...pairsAt(keys, 700)])
    const start = performance.now()
    expect(orderByCoupling(keys, coupling)).toHaveLength(2000)
    expect(performance.now() - start).toBeLessThan(1000)
  })
})
