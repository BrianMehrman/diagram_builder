/**
 * How a method looks inside a structure, in both skins: the same name and the same color for
 * public, protected, private, static and constructor.
 */

import { useCanvasStore } from '../store'
import { METHOD_ROOM_COLORS } from '../views/heightUtils'
import type { InsideMethod } from './insideMethods'
import type { IVMNode } from '../../../shared/types'

/** Color picks the kind of method */
export function methodColor({ name, node }: InsideMethod): string {
  if (name === 'constructor' || name === '__init__') return METHOD_ROOM_COLORS.constructor
  // The method of an interface has no node, so no visibility: it is the default color
  if (node?.metadata.properties?.isStatic === true) return METHOD_ROOM_COLORS.static
  const visibility = node?.metadata.properties?.visibility as string | undefined
  if (visibility && visibility in METHOD_ROOM_COLORS) {
    return METHOD_ROOM_COLORS[visibility as keyof typeof METHOD_ROOM_COLORS]
  }
  return METHOD_ROOM_COLORS.default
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
