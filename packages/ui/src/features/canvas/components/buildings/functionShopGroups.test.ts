import { describe, expect, it } from 'vitest'
import { groupFunctionShops } from './functionShopGroups'

const shops = ['a', 'b', 'c', 'd'].map((id) => ({ id, position: { x: 0, y: 0, z: 0 } }))
const nobody = new Set<string>()

describe('groupFunctionShops', () => {
  it('draws every shop in one group when nothing is selected', () => {
    const groups = groupFunctionShops(shops, null, nobody, nobody, 1)
    expect(groups).toHaveLength(1)
    expect(groups[0]).toMatchObject({ opacity: 1, isSelected: false })
    expect(groups[0]?.shops).toHaveLength(4)
  })

  it('separates the selected shop and fades the rest by distance from it', () => {
    const groups = groupFunctionShops(shops, 'a', new Set(['b']), new Set(['c']), 1)
    const summary = groups.map((g) => [g.shops.map((s) => s.id).join(), g.opacity, g.isSelected])
    expect(summary).toEqual([
      ['a', 1, true],
      ['b', 1, false],
      ['c', 0.5, false],
      ['d', 0.15, false],
    ])
  })

  it('uses the transit map opacity when nothing is selected', () => {
    expect(groupFunctionShops(shops, null, nobody, nobody, 0.15)[0]?.opacity).toBe(0.15)
  })
})
