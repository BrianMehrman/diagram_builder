/**
 * The world every skin must be able to draw: one node of each kind and one edge of each tier.
 *
 * It has two folders, because edges inside one folder are not drawn. Browser tests can pass
 * `conformanceGraph.nodes` and `.edges` to `mockGraph`.
 */

import { SemanticTier } from '@diagram-builder/core'
import type { GroupNode, ParseResult } from '@diagram-builder/core'
import type { IVMEdge, IVMGraph, IVMNode } from '../../../shared/types'

const ALPHA = 'src/alpha/a.ts'
const BETA = 'src/beta/b.ts'

/** Values for every atmosphere indicator */
const INDICATORS = { changeCount: 12, testCoverage: 80, isDeprecated: true, isExported: true }

function node(
  id: string,
  type: IVMNode['type'],
  path: string,
  options: { parentId?: string; properties?: Record<string, unknown> } = {}
): IVMNode {
  return {
    id,
    type,
    lod: SemanticTier.Symbol,
    position: { x: 0, y: 0, z: 0 },
    metadata: { label: id, path, complexity: 20, properties: { ...options.properties } },
    ...(options.parentId !== undefined && { parentId: options.parentId }),
  }
}

const edge = (source: string, target: string, type: IVMEdge['type']): IVMEdge => ({
  id: `${source}--${type}--${target}`,
  source,
  target,
  type,
  lod: SemanticTier.Symbol,
  metadata: {},
})

const inA = { parentId: 'fileA' }
const inB = { parentId: 'fileB' }

/**
 * The node that stands for each kind. A class that others extend looks different, so it is a
 * kind of its own. None of these may extend another class: removing it would change how that
 * class looks, and a test could not tell the two apart.
 */
export const NODE_OF_KIND = {
  file: 'fileEmpty',
  class: 'ClassB',
  'base class': 'BaseB',
  'abstract class': 'AbstractA',
  interface: 'InterfaceB',
  enum: 'EnumB',
  function: 'functionA',
  variable: 'variableA',
  'external library': 'lodash',
} as const

export const EDGES = {
  call: edge('functionA', 'functionB', 'calls'),
  import: edge('fileA', 'fileB', 'imports'),
  extends: edge('ClassA', 'BaseB', 'extends'),
  implements: edge('ClassA', 'InterfaceB', 'implements'),
  'external import': edge('fileA', 'lodash', 'imports'),
}

const countBy = <T extends string>(items: Array<{ type: T }>): Record<T, number> =>
  items.reduce(
    (counts, { type }) => ({ ...counts, [type]: (counts[type] ?? 0) + 1 }),
    {} as Record<T, number>
  )

/** A graph with these nodes and edges; edges without both ends are left out */
export function createGraph(nodes: IVMNode[], edges: IVMEdge[]): IVMGraph {
  const ids = new Set(nodes.map(({ id }) => id))
  const kept = edges.filter(({ source, target }) => ids.has(source) && ids.has(target))
  return {
    nodes,
    edges: kept,
    metadata: {
      name: 'conformance',
      schemaVersion: '1.0.0',
      generatedAt: '2026-01-01T00:00:00.000Z',
      rootPath: '/conformance',
      languages: ['typescript'],
      stats: {
        totalNodes: nodes.length,
        totalEdges: kept.length,
        nodesByType: countBy(nodes),
        edgesByType: countBy(kept),
      },
    },
    bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } },
  }
}

export const conformanceGraph = createGraph(
  [
    node('fileA', 'file', ALPHA),
    node('ClassA', 'class', ALPHA, { ...inA, properties: INDICATORS }),
    node('methodA', 'method', ALPHA, { parentId: 'ClassA' }),
    node('AbstractA', 'class', ALPHA, { ...inA, properties: { isAbstract: true } }),
    node('functionA', 'function', ALPHA, inA),
    node('variableA', 'variable', ALPHA, inA),
    node('fileB', 'file', BETA),
    node('BaseB', 'class', BETA, inB),
    node('ClassB', 'class', BETA, inB),
    node('InterfaceB', 'interface', BETA, inB),
    node('EnumB', 'enum', BETA, inB),
    node('functionB', 'function', BETA, inB),
    node('fileEmpty', 'file', 'src/beta/empty.ts'),
    node('lodash', 'file', 'node_modules/lodash/index.js', { properties: { isExternal: true } }),
  ],
  Object.values(EDGES)
)

export const emptyGraph = createGraph([], [])

/**
 * What the store holds after an import: positions and districts come from it, not from a graph.
 * Every tier has the whole graph, so the skin also gets kinds the app shows only up close.
 */
export function toParseResult(graph: IVMGraph): ParseResult {
  const folders = new Map<string, string[]>()
  for (const { id, type, metadata } of graph.nodes) {
    if (type !== 'file' || metadata.properties?.isExternal) continue
    const folder = metadata.path.split('/').slice(0, -1).join('/')
    folders.set(folder, [...(folders.get(folder) ?? []), id])
  }
  const root: GroupNode = {
    id: 'group:root',
    label: 'root',
    tier: SemanticTier.Repository,
    nodeIds: [],
    children: [...folders].map(([folder, nodeIds]) => ({
      id: `group:${folder}`,
      label: folder,
      tier: SemanticTier.Module,
      nodeIds,
      children: [],
    })),
  }
  const perTier = <T>(value: T): Record<SemanticTier, T> => ({
    [SemanticTier.Repository]: value,
    [SemanticTier.Package]: value,
    [SemanticTier.Module]: value,
    [SemanticTier.File]: value,
    [SemanticTier.Symbol]: value,
    [SemanticTier.Detail]: value,
  })
  return {
    graph,
    hierarchy: { root, tierCount: perTier(0), edgesByTier: perTier([]) },
    tiers: perTier(graph),
  }
}
