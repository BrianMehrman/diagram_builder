/**
 * Which structures have an interior, and what is in them
 */

import { smallBuildingKind } from '../components/buildings/smallBuildingUtils'
import { insideMethods, type InsideMethod } from './insideMethods'
import { methodsByParent } from './methodIndex'
import type { IVMGraph, IVMNode } from '../../../shared/types'

export interface InteriorStructure {
  node: IVMNode
  /** The ones that are drawn, in the order of the floors; empty for a structure without methods */
  methods: readonly InsideMethod[]
  /** How many more methods it has, above the ones that are drawn */
  hiddenCount: number
}

/** At most this many methods of one structure are drawn: each is a few draw calls */
export const MAX_ROOMS = 100

const NO_METHODS: readonly IVMNode[] = []

/**
 * A class, and an interface that has a building of its own. The rest are drawn as small shapes
 * in batches, and there is no room in them. The same for both skins.
 *
 * The parser makes method nodes for classes only. An interface carries the names of its methods
 * (`properties.methods`) and has one entry for each: see `interiorStructures`.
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
    const own = insideMethods(node, methods.get(node.id) ?? NO_METHODS)
    // An interface without names would show an empty box: it has no interior
    if (node.type === 'interface' && own.length === 0) continue
    structures.set(node.id, {
      node,
      methods: own.length > MAX_ROOMS ? own.slice(0, MAX_ROOMS) : own,
      hiddenCount: Math.max(0, own.length - MAX_ROOMS),
    })
  }
  cache.set(graph, structures)
  return structures
}
