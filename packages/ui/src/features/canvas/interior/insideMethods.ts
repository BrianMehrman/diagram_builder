/**
 * What is inside a structure: one entry for each method
 *
 * A class has a method node for each of its methods. An interface has none: the parser keeps only
 * the names, and the API sends them as `properties.methods`. An entry has its node when there is
 * one; a click on an entry without a node means the structure itself, so that no id that is not a
 * node reaches the store.
 */

import { methodName } from './methodLook'
import type { IVMNode } from '../../../shared/types'

export interface InsideMethod {
  /** Unique among the entries of one structure, also when a name is there twice (an overload) */
  key: string
  name: string
  /** The method node; absent for the method of an interface */
  node?: IVMNode
}

/** The names an interface carries, in their order; none when the list is not usable */
export function interfaceMethodNames(node: IVMNode): readonly string[] {
  const names = node.metadata.properties?.methods
  if (!Array.isArray(names) || names.length === 0) return []
  return names.every((name): name is string => typeof name === 'string' && name !== '') ? names : []
}

/** The entries of a structure in the order of the floors (`methods` are its method nodes) */
export function insideMethods(
  structure: IVMNode,
  methods: readonly IVMNode[]
): readonly InsideMethod[] {
  if (methods.length > 0) {
    return methods.map((node) => ({ key: node.id, name: methodName(node), node }))
  }
  if (structure.type !== 'interface') return []
  // The index makes the key unique, as the same name can be there twice
  return interfaceMethodNames(structure).map((name, index) => ({ key: `${name}#${index}`, name }))
}
