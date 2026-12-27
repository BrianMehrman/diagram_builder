import { describe, it, expect } from 'vitest'
import { getIndicatorAvailability } from './indicatorAvailability'
import type { IVMGraph, IVMNode } from '../../../../shared/types'

function graphOf(...nodes: Array<Partial<IVMNode['metadata']>>): IVMGraph {
  return {
    nodes: nodes.map((metadata, i) => ({
      id: `n${i}`,
      type: 'class',
      lod: 1,
      position: { x: 0, y: 0, z: 0 },
      metadata: { label: 'x', path: 'x.ts', ...metadata },
    })),
    edges: [],
  } as unknown as IVMGraph
}

describe('getIndicatorAvailability', () => {
  it('has nothing when no graph is loaded', () => {
    expect(Object.values(getIndicatorAvailability(null)).some(Boolean)).toBe(false)
  })

  it('has nothing for nodes that carry none of the data', () => {
    const result = getIndicatorAvailability(graphOf({}, { properties: { methodCount: 2 } }))
    expect(Object.values(result).some(Boolean)).toBe(false)
  })

  it('counts a change count of 0 as data: the history shows no change', () => {
    const result = getIndicatorAvailability(graphOf({ properties: { changeCount: 0 } }))
    expect(result.cranes).toBe(true)
    expect(result.churnHeight).toBe(true)
  })

  it('counts isDeprecated false as data, and coverage of 0 as data', () => {
    const result = getIndicatorAvailability(
      graphOf({ properties: { isDeprecated: false } }, { properties: { testCoverage: 0 } })
    )
    expect(result.deprecated).toBe(true)
    expect(result.lighting).toBe(true)
  })

  it('reads smog from complexity', () => {
    expect(getIndicatorAvailability(graphOf({ complexity: 3 })).smog).toBe(true)
    expect(getIndicatorAvailability(graphOf({})).smog).toBe(false)
  })
})
