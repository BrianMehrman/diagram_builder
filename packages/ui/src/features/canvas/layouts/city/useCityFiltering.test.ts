// @vitest-environment jsdom
/**
 * useCityFiltering Hook Tests
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useCityFiltering } from './useCityFiltering'
import { useCanvasStore } from '../../store'
import { interiorGraph, symbolTier, toRealisticParseResult } from '../../interior/interiorFixtures'
import type { DistrictLayout } from '../../layout/types'
import type { IVMGraph, IVMNode, IVMEdge, Position3D } from '../../../../shared/types'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createNode(
  id: string,
  type: IVMNode['type'] = 'file',
  dir = 'src/features',
  opts: { parentId?: string; isExternal?: boolean; path?: string } = {}
): IVMNode {
  return {
    id,
    type,
    metadata: {
      label: id,
      path: opts.path ?? (dir ? `${dir}/${id}.ts` : `${id}.ts`),
      properties: { isExternal: opts.isExternal ?? false, depth: 1 },
    },
    lod: 3,
    position: { x: 0, y: 0, z: 0 },
    parentId: opts.parentId,
  }
}

function createEdge(source: string, target: string, type: IVMEdge['type'] = 'imports'): IVMEdge {
  return {
    id: `${source}--${type}--${target}`,
    source,
    target,
    type,
    metadata: {},
    lod: 0,
  }
}

function makeGraph(nodes: IVMNode[], edges: IVMEdge[] = []): IVMGraph {
  return {
    nodes,
    edges,
    metadata: {
      name: 'T',
      schemaVersion: '1.0.0',
      generatedAt: new Date().toISOString(),
      rootPath: 'src/',
      stats: {
        totalNodes: nodes.length,
        totalEdges: edges.length,
        nodesByType: {} as never,
        edgesByType: {} as never,
      },
      languages: [],
    },
    bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } },
  }
}

function buildPositions(nodes: IVMNode[]): Map<string, Position3D> {
  const positions = new Map<string, Position3D>()
  nodes.forEach((n, i) => {
    positions.set(n.id, { x: i * 5, y: 0, z: i * 3 })
  })
  return positions
}

/** One district per entry. Each file is a plot; the nodes after it stand on that plot. */
function buildDistricts(folders: Record<string, string[][]>): DistrictLayout[] {
  const origin = { x: 0, y: 0, z: 0 }
  return Object.entries(folders).map(([id, files]) => ({
    id,
    arc: {
      id,
      arcStart: 0,
      arcEnd: 1,
      innerRadius: 1,
      outerRadius: 2,
      ringDepth: 1,
      nodeCount: files.length,
    },
    blocks: files.map(([fileId = '', ...children]) => ({
      fileId,
      position: origin,
      footprint: { width: 1, depth: 1 },
      children: children.map((nodeId) => ({ nodeId, localPosition: origin })),
    })),
  }))
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('useCityFiltering', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
  })

  describe('internal/external split', () => {
    it('separates internal and external nodes', () => {
      const nodes = [
        createNode('a', 'file'),
        createNode('b', 'class'),
        createNode('ext', 'file', 'node_modules/lodash', { isExternal: true }),
      ]
      const graph = makeGraph(nodes)
      const positions = buildPositions(nodes)

      const { result } = renderHook(() => useCityFiltering(graph, positions, []))

      expect(result.current.internalNodes).toHaveLength(2)
      expect(result.current.externalNodes).toHaveLength(1)
      expect(result.current.externalNodes[0]!.id).toBe('ext')
    })
  })

  describe('methodsByClass', () => {
    const positions = new Map<string, Position3D>()

    // reset() keeps the parse result of the test before
    beforeEach(() => useCanvasStore.getState().clearWorkspaceData())

    it('has the methods of each class when they are only in the full graph (the parse result)', () => {
      // The city is laid out from the Symbol tier, which holds no methods
      const layoutGraph = symbolTier(interiorGraph)
      expect(layoutGraph.nodes.some((n) => n.type === 'method')).toBe(false)
      useCanvasStore.getState().setParseResult(toRealisticParseResult(interiorGraph))

      const { result } = renderHook(() => useCityFiltering(layoutGraph, positions, []))

      const trio = result.current.methodsByClass.get('Trio')!
      // Floor order: public at the bottom, then protected, then private
      expect(trio.map((m) => m.id)).toEqual(['Trio.open', 'Trio.guarded', 'Trio.hidden'])
      expect(result.current.methodsByClass.get('Single')).toHaveLength(1)
      expect(result.current.methodsByClass.get('Empty')).toBeUndefined()
    })

    it('uses the graph it is given when no parse result is in the store (older graph, tests)', () => {
      const { result } = renderHook(() => useCityFiltering(interiorGraph, positions, []))
      expect(result.current.methodsByClass.get('Trio')).toHaveLength(3)
    })

    it('has no methods, and does not fail, for a graph without method nodes', () => {
      const layoutGraph = symbolTier(interiorGraph)
      const { result } = renderHook(() => useCityFiltering(layoutGraph, positions, []))
      expect(result.current.methodsByClass.size).toBe(0)
    })

    it('keeps the internal nodes and the lookup on the layout graph', () => {
      const layoutGraph = symbolTier(interiorGraph)
      useCanvasStore.getState().setParseResult(toRealisticParseResult(interiorGraph))
      const { result } = renderHook(() => useCityFiltering(layoutGraph, positions, []))
      expect(result.current.nodeMap.size).toBe(layoutGraph.nodes.length)
      expect(result.current.internalNodes).toHaveLength(layoutGraph.nodes.length)
    })
  })

  describe('nodeMap', () => {
    it('maps every node by id', () => {
      const nodes = [createNode('a', 'file'), createNode('b', 'class')]
      const graph = makeGraph(nodes)
      const positions = buildPositions(nodes)

      const { result } = renderHook(() => useCityFiltering(graph, positions, []))

      expect(result.current.nodeMap.size).toBe(2)
      expect(result.current.nodeMap.get('a')!.type).toBe('file')
    })
  })

  describe('visibleEdges', () => {
    it('includes imports edges with both endpoints positioned', () => {
      const nodes = [createNode('a'), createNode('b')]
      const graph = makeGraph(nodes, [createEdge('a', 'b', 'imports')])
      const positions = buildPositions(nodes)

      const { result } = renderHook(() => useCityFiltering(graph, positions, []))

      expect(result.current.visibleEdges).toHaveLength(1)
    })

    it('filters out contains edges', () => {
      const nodes = [createNode('a'), createNode('b')]
      const graph = makeGraph(nodes, [createEdge('a', 'b', 'contains')])
      const positions = buildPositions(nodes)

      const { result } = renderHook(() => useCityFiltering(graph, positions, []))

      expect(result.current.visibleEdges).toHaveLength(0)
    })

    it('filters out edges without positioned endpoints', () => {
      const nodes = [createNode('a'), createNode('b')]
      const graph = makeGraph(nodes, [createEdge('a', 'b', 'imports')])
      // Only position node 'a'
      const positions = new Map<string, Position3D>()
      positions.set('a', { x: 0, y: 0, z: 0 })

      const { result } = renderHook(() => useCityFiltering(graph, positions, []))

      expect(result.current.visibleEdges).toHaveLength(0)
    })

    it('includes depends_on and calls edges', () => {
      const nodes = [createNode('a'), createNode('b'), createNode('c')]
      const graph = makeGraph(nodes, [
        createEdge('a', 'b', 'depends_on'),
        createEdge('b', 'c', 'calls'),
      ])
      const positions = buildPositions(nodes)

      const { result } = renderHook(() => useCityFiltering(graph, positions, []))

      expect(result.current.visibleEdges).toHaveLength(2)
    })

    it('includes extends edges', () => {
      const nodes = [createNode('a', 'file', 'src/models'), createNode('b', 'file', 'src/services')]
      const graph = makeGraph(nodes, [createEdge('a', 'b', 'extends')])
      const positions = buildPositions(nodes)

      const { result } = renderHook(() => useCityFiltering(graph, positions, []))

      expect(result.current.visibleEdges).toHaveLength(1)
    })

    it('uses extends not inherits in edge type allowlist', () => {
      const nodes = [createNode('a', 'file', 'src/models'), createNode('b', 'file', 'src/services')]
      const graph = makeGraph(nodes, [
        createEdge('a', 'b', 'extends'),
        createEdge('a', 'b', 'imports'),
      ])
      const positions = buildPositions(nodes)

      const { result } = renderHook(() => useCityFiltering(graph, positions, []))

      const edgeTypes = result.current.visibleEdges.map((e) => e.type)
      expect(edgeTypes).toContain('extends')
      expect(edgeTypes).not.toContain('inherits')
    })
  })

  describe('visibleEdges and folders', () => {
    // src/a: one.ts and two.ts with a function each; src/b: three.ts with a function
    const districts = buildDistricts({
      'src/a': [
        ['one', 'fnOne'],
        ['two', 'fnTwo'],
      ],
      'src/b': [['three', 'fnThree']],
    })
    const nodes = [
      ...['one', 'two', 'three'].map((id) => createNode(id)),
      ...['fnOne', 'fnTwo', 'fnThree'].map((id) => createNode(id, 'function')),
      createNode('lib', 'module', 'lib', { isExternal: true }),
    ]
    const drawn = (...edges: IVMEdge[]) => {
      const graph = makeGraph(nodes, edges)
      const { result } = renderHook(() => useCityFiltering(graph, buildPositions(nodes), districts))
      return result.current.visibleEdges.map((e) => `${e.source} ${e.type} ${e.target}`)
    }

    it.each(['imports', 'depends_on', 'calls', 'extends', 'implements'] as const)(
      'draws %s between two folders, and not inside one',
      (type) => {
        expect(drawn(createEdge('one', 'two', type), createEdge('one', 'three', type))).toEqual([
          `one ${type} three`,
        ])
      }
    )

    it('knows the folder of the functions in a file', () => {
      expect(
        drawn(createEdge('fnOne', 'fnTwo', 'calls'), createEdge('fnOne', 'fnThree', 'calls'))
      ).toEqual(['fnOne calls fnThree'])
    })

    it('draws the edges of a selected node inside its folder, and no others there', () => {
      useCanvasStore.getState().selectNode('one')
      expect(
        drawn(createEdge('one', 'two'), createEdge('two', 'one'), createEdge('fnOne', 'fnTwo'))
      ).toEqual(['one imports two', 'two imports one'])
    })

    it('draws edges to external libraries', () => {
      expect(drawn(createEdge('one', 'lib'))).toEqual(['one imports lib'])
    })

    it('does not draw a function that calls itself, even when it is selected', () => {
      useCanvasStore.getState().selectNode('fnOne')
      expect(drawn(createEdge('fnOne', 'fnOne', 'calls'))).toEqual([])
    })
  })
})
