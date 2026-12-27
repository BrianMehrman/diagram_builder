/**
 * Which structures have an interior, and what is in them
 */

import { smallBuildingKind } from '../components/buildings/smallBuildingUtils'
import { methodsByParent } from './methodIndex'
import type { IVMGraph, IVMNode } from '../../../shared/types'

export interface InteriorStructure {
  node: IVMNode
  /** In the order of the floors; empty for a structure without methods */
  methods: readonly IVMNode[]
}

const NO_METHODS: readonly IVMNode[] = []

/**
 * A class, and an interface that has a building of its own. The rest are drawn as small shapes
 * in batches, and there is no room in them. The same for both skins.
 *
 * The parser makes method nodes for classes only. An interface keeps just the number of its
 * methods (the names do not leave the database), so there is nothing to draw in it: see
 * `interiorStructures`.
 */
export function hasInterior(node: IVMNode): boolean {
  if (node.metadata.properties?.isExternal === true) return false
  return node.type === 'class' || (node.type === 'interface' && smallBuildingKind(node) === null)
}

const cache = new WeakMap<IVMGraph, ReadonlyMap<string, InteriorStructure>>()

/** Id → structure with an interior. Built once for a graph. */
export function interiorStructures(graph: IVMGraph): ReadonlyMap<string, InteriorStructure> {
  const cached = cache.get(graph)
  if (cached) return cached
  const methods = methodsByParent(graph)
  const structures = new Map<string, InteriorStructure>()
  for (const node of graph.nodes) {
    if (!hasInterior(node)) continue
    const own = methods.get(node.id) ?? NO_METHODS
    // An interface without method nodes would show an empty box: it has no interior
    if (node.type === 'interface' && own.length === 0) continue
    structures.set(node.id, { node, methods: own })
  }
  cache.set(graph, structures)
  return structures
}
