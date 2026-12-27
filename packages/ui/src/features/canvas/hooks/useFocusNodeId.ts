/**
 * The node the city focuses on. The city is laid out from the Symbol tier, which has no methods,
 * so a selected method cannot be found in it: the focus is the class that holds the method. The
 * method itself stays the selected node (details, HUD, its room); only the dimming and the
 * connections of the structures follow the focus.
 */

import { useCanvasStore } from '../store'
import type { IVMGraph } from '../../../shared/types'

const cache = new WeakMap<IVMGraph, ReadonlyMap<string, string>>()

/** Method id → id of its class, built once per graph */
function classOfMethods(graph: IVMGraph): ReadonlyMap<string, string> {
  const cached = cache.get(graph)
  if (cached) return cached
  const classOf = new Map<string, string>()
  for (const { id, type, parentId } of graph.nodes) {
    if (type === 'method' && parentId) classOf.set(id, parentId)
  }
  cache.set(graph, classOf)
  return classOf
}

/** The class of a selected method, else the selected node itself */
export function resolveFocusNodeId(
  selectedNodeId: string | null,
  fullGraph: IVMGraph | undefined
): string | null {
  if (selectedNodeId === null || !fullGraph) return selectedNodeId
  return classOfMethods(fullGraph).get(selectedNodeId) ?? selectedNodeId
}

export function useFocusNodeId(): string | null {
  return useCanvasStore((s) => resolveFocusNodeId(s.selectedNodeId, s.parseResult?.graph))
}
