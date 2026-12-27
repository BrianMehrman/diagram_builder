/**
 * Graphs made the way the parser makes them: the methods of a class are nodes of the Detail
 * tier (`lod` 5) with the id of their class as `parentId`. The city is laid out from the Symbol
 * tier, which has no methods, so a test that hands a method to the layout shows nothing real.
 */

import { SemanticTier } from '@diagram-builder/core'
import type { ParseResult } from '@diagram-builder/core'
import { createGraph, toParseResult } from '../skins/conformanceFixtures'
import type { IVMGraph, IVMNode } from '../../../shared/types'

const FILE = 'src/area/shapes.ts'
const REMOTE = 'src/remote/far.ts'

function make(
  id: string,
  type: IVMNode['type'],
  lod: SemanticTier,
  properties: Record<string, unknown> = {},
  parentId?: string,
  path = FILE
): IVMNode {
  return {
    id,
    type,
    lod,
    position: { x: 0, y: 0, z: 0 },
    metadata: { label: id, path, complexity: 3, properties },
    ...(parentId !== undefined && { parentId }),
  }
}

/** A class and the methods it holds. `methodCount` is a property of the class, as in the parser. */
export function classWithMethods(
  id: string,
  methods: ReadonlyArray<{ name: string; visibility?: string; isStatic?: boolean }>,
  parentId = 'file',
  path = FILE
): IVMNode[] {
  const holder = make(
    id,
    'class',
    SemanticTier.Symbol,
    { methodCount: methods.length },
    parentId,
    path
  )
  return [
    holder,
    ...methods.map(({ name, visibility = 'public', isStatic = false }) =>
      make(`${id}.${name}`, 'method', SemanticTier.Detail, { visibility, isStatic }, id, path)
    ),
  ]
}

/** A file with a class of one method, one of three (in the wrong order) and one of none */
export const interiorNodes: IVMNode[] = [
  make('file', 'file', SemanticTier.File),
  ...classWithMethods('Single', [{ name: 'only' }]),
  ...classWithMethods('Trio', [
    { name: 'hidden', visibility: 'private' },
    { name: 'open' },
    { name: 'guarded', visibility: 'protected' },
  ]),
  ...classWithMethods('Empty', []),
  // Another folder, so far from the others that its interior is not near them
  make('fileRemote', 'file', SemanticTier.File, {}, undefined, REMOTE),
  ...classWithMethods('Remote', [{ name: 'faraway' }, { name: 'distant' }], 'fileRemote', REMOTE),
]

export const interiorGraph: IVMGraph = createGraph(interiorNodes, [])

/** The Symbol tier of a graph: everything above the Detail tier, so no methods */
export function symbolTier(graph: IVMGraph): IVMGraph {
  const nodes = graph.nodes.filter(({ lod }) => lod < SemanticTier.Detail)
  return createGraph(nodes, graph.edges)
}

/** What the store holds after an import: the full graph, and tiers without the Detail nodes */
export function toRealisticParseResult(graph: IVMGraph): ParseResult {
  const symbol = symbolTier(graph)
  const base = toParseResult(graph)
  const tiers = { ...base.tiers }
  for (const tier of [
    SemanticTier.Repository,
    SemanticTier.Package,
    SemanticTier.Module,
    SemanticTier.File,
    SemanticTier.Symbol,
  ]) {
    tiers[tier] = symbol
  }
  return { ...base, tiers }
}
