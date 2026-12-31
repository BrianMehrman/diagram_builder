import { describe, expect, it } from 'vitest'
import { getEdgeIndex } from '../canvas/edgeIndex'
import { parseConnectionQuery, searchConnections } from './connectionSearch'
import type { EdgeType } from '@diagram-builder/core'
import type { IVMGraph, IVMNode } from '../../shared/types'

describe('parseConnectionQuery', () => {
  it.each([
    ['a -> b', { from: 'a', to: 'b' }],
    ['a->', { from: 'a', to: '' }],
    ['->b', { from: '', to: 'b' }],
    ['a → b', { from: 'a', to: 'b' }],
    ['->', null],
    [' → ', null],
    ['a', null],
    ['', null],
    ['a -> b -> c', { from: 'a', to: 'b -> c' }],
  ])('reads "%s"', (query, expected) => {
    expect(parseConnectionQuery(query)).toEqual(expected)
  })
})

const ROOT = '/home/builder/checkout-logger'

function node(id: string, label: string, file: string, type: IVMNode['type'] = 'function') {
  return {
    id,
    type,
    position: { x: 0, y: 0, z: 0 },
    lod: 1,
    metadata: { label, path: `${ROOT}/${file}` },
  } as IVMNode
}

function edge(source: string, type: EdgeType, target: string) {
  return { id: `${source}-${type}-${target}`, source, target, type, lod: 1, metadata: {} }
}

function graphOf(nodes: IVMNode[], edges: ReturnType<typeof edge>[]) {
  return { nodes, edges, metadata: { rootPath: ROOT } } as unknown as IVMGraph
}

const graph = graphOf(
  [
    node('run', 'Db.runQuery', 'src/db/store.ts', 'method'),
    node('parse', 'parse', 'src/parser/parse.ts'),
    node('log', 'log', 'src/logger.ts'),
    node('file', 'store.ts', 'src/db/store.ts', 'file'),
    node('base', 'Base', 'src/base.ts', 'class'),
    node('lib', 'pg', 'external:pg', 'file'),
  ],
  [
    edge('run', 'calls', 'log'),
    edge('parse', 'calls', 'run'),
    edge('parse', 'calls', 'log'),
    edge('file', 'imports', 'lib'),
    edge('file', 'depends_on', 'base'),
    edge('base', 'extends', 'parse'),
    edge('base', 'implements', 'log'),
    edge('file', 'exports', 'run'),
    edge('file', 'contains', 'run'),
  ]
)

function search(query: string, searched: IVMGraph = graph) {
  const { matches, total } = searchConnections(searched, getEdgeIndex(searched), query)
  return {
    total,
    found: matches.map((m) => `${m.source.id} ${m.edge.type} ${m.target.id}`),
  }
}

describe('searchConnections', () => {
  it('lists what a node uses', () => {
    expect(search('runQuery ->').found).toEqual(['run calls log'])
  })

  it('lists what uses a node', () => {
    expect(search('-> runQuery').found).toEqual(['parse calls run'])
  })

  it('lists the connections from one match to the other', () => {
    expect(search('parser -> logger').found).toEqual(['parse calls log'])
  })

  it('finds every kind of dependency, and neither exports nor containment', () => {
    expect(search('store.ts ->').found.sort()).toEqual([
      'file depends_on base',
      'file imports lib',
      'run calls log',
    ])
    expect(search('base ->').found.sort()).toEqual(['base extends parse', 'base implements log'])
  })

  it('matches part of a path, in any case', () => {
    expect(search('SRC/PARS -> LOG').found).toEqual(['parse calls log'])
  })

  it('never matches a folder above the root of the repository', () => {
    expect(search('checkout ->')).toEqual({ found: [], total: 0 })
    expect(search('-> builder')).toEqual({ found: [], total: 0 })
  })

  it('lists a connection once when both ends match both sides', () => {
    expect(search('src/db -> src/db', graph).found).toEqual([])
    const loop = graphOf([node('a', 'again', 'a.ts')], [edge('a', 'calls', 'a')])
    expect(search('again -> again', loop)).toEqual({ found: ['a calls a'], total: 1 })
  })

  it('finds nothing without text on either side, or without an arrow', () => {
    expect(search('->')).toEqual({ found: [], total: 0 })
    expect(search('runQuery')).toEqual({ found: [], total: 0 })
  })

  it('puts the exact label first, then labels that start with the text, each by label', () => {
    const ordered = graphOf(
      [
        node('z', 'zz', 'send/z.ts'),
        node('a', 'aSend', 'a.ts'),
        node('p2', 'sendTwo', 'b.ts'),
        node('p1', 'sendOne', 'c.ts'),
        node('e', 'Send', 'd.ts'),
        node('t', 'target', 't.ts'),
      ],
      ['z', 'a', 'p2', 'p1', 'e'].map((id) => edge(id, 'calls', 't'))
    )

    expect(search('send ->', ordered).found.map((found) => found.split(' ')[0])).toEqual([
      'e',
      'p1',
      'p2',
      'a',
      'z',
    ])
  })

  it('gives at most 20 matches and counts all of them', () => {
    const names = Array.from({ length: 25 }, (_, i) => `n${String(i).padStart(2, '0')}`)
    const many = graphOf(
      [node('hub', 'hub', 'hub.ts'), ...names.map((name) => node(name, name, `${name}.ts`))],
      names.map((name) => edge('hub', 'calls', name))
    )

    const { found, total } = search('hub ->', many)

    expect(total).toBe(25)
    expect(found).toHaveLength(20)
    expect(found[0]).toBe('hub calls n00')
    expect(found[19]).toBe('hub calls n19')
  })
})
