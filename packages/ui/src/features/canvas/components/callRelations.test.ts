import { describe, it, expect } from 'vitest'
import { callRelations } from './callRelations'
import { buildEdgeIndex } from '../edgeIndex'
import type { IVMEdge, IVMNode } from '../../../shared/types'

const node = (id: string, type: IVMNode['type'], parentId?: string): IVMNode => ({
  id,
  type,
  lod: 4,
  position: { x: 0, y: 0, z: 0 },
  metadata: { label: id, path: 'a.ts' },
  ...(parentId !== undefined && { parentId }),
})

const call = (source: string, target: string, type: IVMEdge['type'] = 'calls'): IVMEdge => ({
  id: `${source}--${type}--${target}`,
  source,
  target,
  type,
  lod: 4,
  metadata: {},
})

const A = node('A', 'class')
const aRun = node('A.run', 'method', 'A')
const aStop = node('A.stop', 'method', 'A')

describe('callRelations', () => {
  it('lists what a method calls and who calls it, with the own end', () => {
    const index = buildEdgeIndex([
      call('A.run', 'helper'),
      call('A.run', 'B.go'),
      call('helper', 'A.run'),
    ])
    const { calls, calledBy } = callRelations(index, aRun, [])
    expect(calls.map((e) => [e.otherId, e.ownId])).toEqual([
      ['helper', 'A.run'],
      ['B.go', 'A.run'],
    ])
    expect(calledBy.map((e) => [e.otherId, e.ownId])).toEqual([['helper', 'A.run']])
  })

  it('keeps the edge of each entry', () => {
    const edge = call('A.run', 'helper')
    const { calls } = callRelations(buildEdgeIndex([edge]), aRun, [])
    expect(calls[0]!.edge).toBe(edge)
  })

  it('ignores edges that are not calls', () => {
    const index = buildEdgeIndex([call('A.run', 'helper', 'imports'), call('B', 'A', 'extends')])
    expect(callRelations(index, aRun, [])).toEqual({ calls: [], calledBy: [] })
  })

  it('shows a function calling a class as called by for the class', () => {
    const index = buildEdgeIndex([call('helper', 'A')])
    const { calls, calledBy } = callRelations(index, A, [aRun, aStop])
    expect(calls).toEqual([])
    expect(calledBy.map((e) => [e.otherId, e.ownId])).toEqual([['helper', 'A']])
  })

  it('reads the calls of the methods of a class', () => {
    const index = buildEdgeIndex([call('A.run', 'B.go'), call('helper', 'A.stop')])
    const { calls, calledBy } = callRelations(index, A, [aRun, aStop])
    expect(calls.map((e) => [e.otherId, e.ownId])).toEqual([['B.go', 'A.run']])
    expect(calledBy.map((e) => [e.otherId, e.ownId])).toEqual([['helper', 'A.stop']])
  })

  it('leaves out calls between the class and its own methods', () => {
    const index = buildEdgeIndex([
      call('A.run', 'A.stop'),
      call('A.stop', 'A'),
      call('A.run', 'A.run'),
    ])
    expect(callRelations(index, A, [aRun, aStop])).toEqual({ calls: [], calledBy: [] })
  })

  it('leaves out a call of a method to itself', () => {
    const index = buildEdgeIndex([call('A.run', 'A.run')])
    expect(callRelations(index, aRun, [])).toEqual({ calls: [], calledBy: [] })
  })

  it('gives one entry per edge when two methods call the same function', () => {
    const index = buildEdgeIndex([call('A.run', 'helper'), call('A.stop', 'helper')])
    const { calls } = callRelations(index, A, [aRun, aStop])
    expect(calls.map((e) => [e.otherId, e.ownId])).toEqual([
      ['helper', 'A.run'],
      ['helper', 'A.stop'],
    ])
  })

  it('does not list a method of another class as own', () => {
    const index = buildEdgeIndex([call('B.go', 'A.run')])
    const { calledBy } = callRelations(index, A, [aRun, aStop])
    expect(calledBy.map((e) => e.otherId)).toEqual(['B.go'])
  })
})
