import { describe, expect, it } from 'vitest'
import { certainCallPairs } from './certainCalls'
import { createGraph } from './skins/conformanceFixtures'
import { interiorNodes } from './interior/interiorFixtures'
import type { IVMEdge } from '../../shared/types'

/** A call of the full graph; without `uncertain` it has no properties, as in an older import */
const call = (source: string, target: string, uncertain?: boolean): IVMEdge => ({
  id: `${source}--calls--${target}`,
  source,
  target,
  type: 'calls',
  lod: 5,
  metadata: uncertain === undefined ? {} : { properties: { uncertain } },
})

const pairsOf = (...calls: IVMEdge[]) => certainCallPairs(createGraph(interiorNodes, calls))

describe('certainCallPairs', () => {
  it('has a pair of classes when one of the calls of their methods is certain', () => {
    const pairs = pairsOf(
      call('Trio.open', 'Single.only', true),
      call('Trio.hidden', 'Single.only', false)
    )
    expect([...pairs]).toEqual(['Trio->Single'])
  })

  it('takes a call without the flag as certain', () => {
    expect([...pairsOf(call('Trio.open', 'Single.only'))]).toEqual(['Trio->Single'])
  })
})
