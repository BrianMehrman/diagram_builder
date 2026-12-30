import { describe, expect, it } from 'vitest'
import { SemanticTier } from '@diagram-builder/core'
import { getEdgeIndex } from '../edgeIndex'
import { methodsByParent } from '../interior/methodIndex'
import { classWithMethods } from '../interior/interiorFixtures'
import { createGraph } from '../skins/conformanceFixtures'
import { callHighlight } from './callHighlight'
import type { IVMEdge, IVMGraph, IVMNode } from '../../../shared/types'

const call = (source: string, target: string, type: IVMEdge['type'] = 'calls'): IVMEdge => ({
  id: `${source}--${type}--${target}`,
  source,
  target,
  type,
  lod: SemanticTier.Detail,
  metadata: {},
})

const plain = (id: string, type: IVMNode['type']): IVMNode => ({
  id,
  type,
  lod: SemanticTier.Symbol,
  position: { x: 0, y: 0, z: 0 },
  metadata: { label: id, path: 'src/x.ts', complexity: 1, properties: {} },
})

// The full graph: methods and raw call edges, as the parser makes them
const nodes = [
  plain('file', 'file'),
  ...classWithMethods('ClassA', [{ name: 'run' }, { name: 'stop' }]),
  ...classWithMethods('ClassB', [{ name: 'go' }, { name: 'idle' }]),
  ...classWithMethods('ClassC', [{ name: 'lonely' }]),
  plain('helper', 'function'),
  plain('Face', 'interface'),
]
const edges = [
  call('ClassA.run', 'ClassB.go'),
  call('ClassA.run', 'ClassA.stop'),
  call('helper', 'ClassA.stop'),
  call('file', 'ClassA.run'),
  call('ClassB.idle', 'helper'),
  call('ClassA.run', 'ClassC.lonely', 'imports'),
]
const graph: IVMGraph = createGraph(nodes, edges)

const highlightFor = (id: string | null, from: IVMGraph = graph) =>
  callHighlight(from, getEdgeIndex(from), methodsByParent(from), id)

describe('callHighlight', () => {
  it('maps a method call to the pair of classes and keeps the raw id', () => {
    const result = highlightFor('ClassA.run')
    expect(result?.pairs).toEqual(new Set(['ClassA->ClassB', 'file->ClassA']))
    expect(result?.edgeIds.has('ClassA.run--calls--ClassB.go')).toBe(true)
  })

  it('ignores the calls between the methods of the same class', () => {
    const result = highlightFor('ClassA')
    expect(result?.edgeIds.has('ClassA.run--calls--ClassA.stop')).toBe(false)
    expect(result?.pairs.has('ClassA->ClassA')).toBe(false)
  })

  it('takes the calls of all methods of a class, outgoing and incoming', () => {
    const result = highlightFor('ClassA')
    expect(result?.pairs).toEqual(new Set(['ClassA->ClassB', 'helper->ClassA', 'file->ClassA']))
  })

  it('is directional', () => {
    expect(highlightFor('ClassA.run')?.pairs.has('ClassB->ClassA')).toBe(false)
    expect(highlightFor('ClassB.go')?.pairs).toEqual(new Set(['ClassA->ClassB']))
  })

  it('maps a call of a top-level function to the function', () => {
    expect(highlightFor('ClassB')?.pairs).toEqual(new Set(['ClassA->ClassB', 'ClassB->helper']))
  })

  it('returns null for a node that is not a method or a class', () => {
    expect(highlightFor('Face')).toBeNull()
    expect(highlightFor('helper')).toBeNull()
    expect(highlightFor('file')).toBeNull()
  })

  it('returns null without a selection, without calls, or for an unknown id', () => {
    expect(highlightFor(null)).toBeNull()
    expect(highlightFor('ClassC.lonely')).toBeNull()
    expect(highlightFor('ClassC')).toBeNull()
    expect(highlightFor('nothing')).toBeNull()
  })

  it('returns null for a method that only calls inside its own class', () => {
    const inner = createGraph(nodes, [call('ClassA.run', 'ClassA.stop')])
    expect(highlightFor('ClassA.run', inner)).toBeNull()
  })

  it('returns null when all calls of the class stay inside it', () => {
    const inner = createGraph(nodes, [call('ClassA.run', 'ClassA.stop')])
    expect(highlightFor('ClassA', inner)).toBeNull()
  })
})
