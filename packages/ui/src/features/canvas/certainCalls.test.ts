import { describe, expect, it } from 'vitest'
import { certainCallPairs } from './certainCalls'
import { createGraph } from './skins/conformanceFixtures'
import { interiorNodes } from './interior/interiorFixtures'
import type { IVMEdge, IVMNode } from '../../shared/types'

/** A call of the full graph; without `uncertain` it has no properties, as in an older import */
const call = (source: string, target: string, uncertain?: boolean): IVMEdge => ({
  id: `${source}--calls--${target}`,
  source,
  target,
  type: 'calls',
  lod: 5,
  metadata: uncertain === undefined ? {} : { properties: { uncertain } },
})

const helper: IVMNode = {
  id: 'helper',
  type: 'function',
  lod: 4,
  position: { x: 0, y: 0, z: 0 },
  parentId: 'file',
  metadata: { label: 'helper', path: 'src/area/shapes.ts' },
}

const pairsOf = (...calls: IVMEdge[]) =>
  certainCallPairs(createGraph([...interiorNodes, helper], calls))

describe('certainCallPairs', () => {
  it('has a pair of classes when one of the calls of their methods is certain', () => {
    const pairs = pairsOf(
      call('Trio.open', 'Single.only', true),
      call('Trio.hidden', 'Single.only', false)
    )
    expect([...pairs]).toEqual(['Trio->Single'])
  })

  it('has no pair when its only call is uncertain', () => {
    expect([...pairsOf(call('Trio.open', 'Single.only', true))]).toEqual([])
  })

  it('takes a call without the flag as certain', () => {
    expect([...pairsOf(call('Trio.open', 'Single.only'))]).toEqual(['Trio->Single'])
  })

  it('keeps a file or a function at the start of a call as it is', () => {
    const pairs = pairsOf(call('file', 'Single.only', false), call('helper', 'Remote', false))
    expect([...pairs]).toEqual(['file->Single', 'helper->Remote'])
  })

  it('looks at calls only', () => {
    const imports: IVMEdge = { ...call('file', 'fileRemote'), type: 'imports' }
    expect([...pairsOf(imports)]).toEqual([])
  })

  it('is made once per graph', () => {
    const graph = createGraph(interiorNodes, [call('Trio.open', 'Single.only')])
    expect(certainCallPairs(graph)).toBe(certainCallPairs(graph))
  })
})
