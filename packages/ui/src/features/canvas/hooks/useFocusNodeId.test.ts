import { describe, expect, it } from 'vitest'
import { SemanticTier } from '@diagram-builder/core'
import { interiorGraph } from '../interior/interiorFixtures'
import { createGraph } from '../skins/conformanceFixtures'
import { resolveFocusNodeId } from './useFocusNodeId'
import type { IVMEdge } from '../../../shared/types'

describe('resolveFocusNodeId', () => {
  it('is the class of a selected method', () => {
    expect(resolveFocusNodeId('Trio.open', interiorGraph)).toBe('Trio')
  })

  it.each(['Trio', 'file', 'unknown'])('is the selected node itself for %s', (id) => {
    expect(resolveFocusNodeId(id, interiorGraph)).toBe(id)
  })

  it('is nothing without a selection, and the selection without a graph', () => {
    expect(resolveFocusNodeId(null, interiorGraph)).toBeNull()
    expect(resolveFocusNodeId('Trio.open', undefined)).toBe('Trio.open')
  })

  it('follows the parent of the method in the graph that is given', () => {
    const edge: IVMEdge = {
      id: 'e',
      source: 'Trio',
      target: 'Single',
      type: 'calls',
      lod: SemanticTier.Symbol,
      metadata: {},
    }
    expect(resolveFocusNodeId('Single.only', createGraph(interiorGraph.nodes, [edge]))).toBe(
      'Single'
    )
  })
})
