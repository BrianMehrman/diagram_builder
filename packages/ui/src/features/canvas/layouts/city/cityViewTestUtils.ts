/**
 * Shared fixtures for the CityView suites.
 *
 * The city has two districts with one file each, so edges between them are drawn:
 * edges inside one district are skipped. Positions come from the districts, as in the app.
 */

import { SemanticTier } from '@diagram-builder/core'
import type { GroupNode, ParseResult } from '@diagram-builder/core'
import type { IVMEdge, IVMGraph, IVMNode, Position3D } from '../../../../shared/types'
import type { DistrictLayout } from '../../layout/types'
import { useCanvasStore } from '../../store'

type NodeProps = Record<string, unknown>

function node(
  id: string,
  type: IVMNode['type'],
  path: string,
  extra: { parentId?: string; props?: NodeProps } = {}
): IVMNode {
  return {
    id,
    type,
    metadata: { label: id, path, properties: { isExternal: false, depth: 1, ...extra.props } },
    lod: 3,
    position: { x: 0, y: 0, z: 0 },
    ...(extra.parentId !== undefined && { parentId: extra.parentId }),
  }
}

export function edge(source: string, target: string, type: IVMEdge['type']): IVMEdge {
  return { id: `${source}--${type}--${target}`, source, target, type, metadata: {}, lod: 0 }
}

const FEATURES_FILE = 'src/features/user.ts'
const UTILS_FILE = 'src/utils/format.ts'

export const NODES: IVMNode[] = [
  node('file-a', 'file', FEATURES_FILE),
  node('class-b', 'class', FEATURES_FILE, { parentId: 'file-a' }),
  node('func-c', 'function', FEATURES_FILE, { parentId: 'file-a' }),
  node('abs-f', 'class', FEATURES_FILE, { parentId: 'file-a', props: { isAbstract: true } }),
  node('file-d', 'file', UTILS_FILE),
  node('iface-e', 'interface', UTILS_FILE, { parentId: 'file-d' }),
  node('class-g', 'class', UTILS_FILE, { parentId: 'file-d' }),
  node('func-h', 'function', UTILS_FILE, { parentId: 'file-d' }),
  node('var-i', 'variable', UTILS_FILE, { parentId: 'file-d' }),
  node('ext-lib', 'file', 'node_modules/lodash/index.js', { props: { isExternal: true } }),
]

export const EDGES: IVMEdge[] = [
  edge('func-c', 'func-h', 'calls'), // across districts, overhead
  edge('class-b', 'func-c', 'calls'), // inside one district, not drawn
  edge('file-a', 'file-d', 'imports'), // across districts, underground
  edge('class-g', 'class-b', 'extends'), // across districts, underground
  edge('file-a', 'ext-lib', 'imports'), // to an external library
]

export const GRAPH: IVMGraph = {
  nodes: NODES,
  edges: EDGES,
  metadata: {
    name: 'TestProject',
    schemaVersion: '1.0.0',
    generatedAt: '2026-12-26T00:00:00.000Z',
    rootPath: 'src/',
    languages: [],
    stats: {
      totalNodes: NODES.length,
      totalEdges: EDGES.length,
      nodesByType: { file: 3, class: 3, function: 2, interface: 1, variable: 1 } as never,
      edgesByType: { calls: 2, imports: 2, extends: 1 } as never,
    },
  },
  bounds: { min: { x: -30, y: 0, z: -10 }, max: { x: 30, y: 0, z: 10 } },
}

const FEATURES_ARC = {
  id: 'src/features',
  arcStart: 0,
  arcEnd: Math.PI,
  innerRadius: 10,
  outerRadius: 20,
  ringDepth: 1,
  nodeCount: 4,
}

const UTILS_ARC = {
  id: 'src/utils',
  arcStart: Math.PI,
  arcEnd: 2 * Math.PI,
  innerRadius: 10,
  outerRadius: 20,
  ringDepth: 1,
  nodeCount: 4,
}

export const DISTRICT_ARCS = [FEATURES_ARC, UTILS_ARC]

function block(fileId: string, x: number, children: Array<[string, number]>) {
  return {
    fileId,
    position: { x, y: 0, z: 0 },
    footprint: { width: 8, depth: 8 },
    children: children.map(([nodeId, dx]) => ({ nodeId, localPosition: { x: dx, y: 0, z: 0 } })),
  }
}

export const DISTRICTS: DistrictLayout[] = [
  {
    id: 'group:features',
    arc: FEATURES_ARC,
    blocks: [
      block('file-a', -20, [
        ['class-b', -2],
        ['func-c', 0],
        ['abs-f', 2],
      ]),
    ],
  },
  {
    id: 'group:utils',
    arc: UTILS_ARC,
    blocks: [
      block('file-d', 20, [
        ['iface-e', -2],
        ['class-g', 0],
        ['func-h', 2],
        ['var-i', 3],
      ]),
    ],
  },
]

/** Node positions the way the layout hook reports them: block origin plus local offset */
export function buildPositions(): Map<string, Position3D> {
  const positions = new Map<string, Position3D>()
  for (const district of DISTRICTS) {
    for (const b of district.blocks) {
      positions.set(b.fileId, b.position)
      for (const c of b.children) {
        positions.set(c.nodeId, { ...b.position, x: b.position.x + c.localPosition.x })
      }
    }
  }
  positions.set('ext-lib', { x: 50, y: 0, z: 30 })
  return positions
}

/** What the mocked useCityLayout returns. Tests read and replace these fields. */
export const cityLayoutMock = {
  graph: GRAPH,
  positions: buildPositions(),
  districtArcs: DISTRICT_ARCS,
  districts: DISTRICTS,
  groundWidth: 100,
  groundDepth: 100,
  bounds: { min: { x: -50, y: 0, z: -50 }, max: { x: 50, y: 20, z: 50 } },
  externalZones: [],
}

/** x of a node, to tell which node a mocked wire or pipe runs to */
export function xOf(id: string): number {
  const position = cityLayoutMock.positions.get(id)
  if (!position) throw new Error(`No position for ${id}`)
  return position.x
}

/** Parse result with one Module group per district, as the store holds it in the app */
export function buildParseResult(): ParseResult {
  const groups: Array<[string, string[]]> = [
    ['group:features', ['file-a']],
    ['group:utils', ['file-d']],
  ]
  const root: GroupNode = {
    id: 'group:root',
    label: 'root',
    tier: SemanticTier.Repository,
    nodeIds: [],
    children: groups.map(([id, nodeIds]) => ({
      id,
      label: id,
      tier: SemanticTier.Module,
      nodeIds,
      children: [],
    })),
  }
  const hierarchy = {
    root,
    tierCount: {} as Record<SemanticTier, number>,
    edgesByTier: {} as Record<SemanticTier, never[]>,
  }
  const tiers = Object.fromEntries(
    Object.values(SemanticTier)
      .filter((t) => typeof t === 'number')
      .map((t) => [t, GRAPH])
  ) as Record<SemanticTier, IVMGraph>
  return { graph: GRAPH, hierarchy, tiers }
}

/** Default store with the parse result that gives the city its districts */
export function resetCityStore(): void {
  useCanvasStore.getState().reset()
  useCanvasStore.setState({ parseResult: null, resolver: null })
  useCanvasStore.getState().setParseResult(buildParseResult())
}
