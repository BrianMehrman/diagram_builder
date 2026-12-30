/**
 * How a method looks inside a structure, in both skins: the same name and the same color for
 * public, protected, private, static and constructor.
 */

import { useCanvasStore } from '../store'
import { getVisibilityHex, VISIBILITY_HEX } from '../visibilityPalette'
import type { InsideMethod } from './insideMethods'
import type { IVMNode } from '../../../shared/types'

/** A constructor is named `constructor` (TypeScript, JavaScript) or `__init__` (Python) */
export const isConstructorMethod = (name: string): boolean =>
  name === 'constructor' || name === '__init__'

/** Color picks the kind of method */
export function methodColor({ name, node }: InsideMethod): string {
  if (isConstructorMethod(name)) return VISIBILITY_HEX.constructor
  // The method of an interface has no node, so no visibility: it is shown as public
  if (node?.metadata.properties?.isStatic === true) return VISIBILITY_HEX.static
  const visibility = node?.metadata.properties?.visibility
  // `unknown` is the key of an entity without a visibility; a method is public then
  if (
    typeof visibility === 'string' &&
    visibility !== 'unknown' &&
    Object.hasOwn(VISIBILITY_HEX, visibility)
  ) {
    return getVisibilityHex(visibility)
  }
  return VISIBILITY_HEX.public
}

/** The method's own name, without its class or file */
export const methodName = (method: IVMNode): string =>
  (method.metadata.label ?? method.id).split('/').pop()?.split('.').pop() ?? method.id

/** The method that was flown to or picked stands out from the others (a method without a node never does) */
export const useIsMarked = (id: string | undefined): boolean =>
  useCanvasStore(
    (state) => id !== undefined && (state.selectedNodeId === id || state.highlightedNodeId === id)
  )

export const MARK_COLOR = '#fbbf24'
