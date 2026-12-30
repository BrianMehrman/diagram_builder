/**
 * The edge index of the loaded graph, or null when none is loaded
 *
 * The index is cached per graph object (see edgeIndex.ts), so the same object comes back until
 * a new graph is set.
 */

import { getEdgeIndex } from '../edgeIndex'
import type { EdgeIndex } from '../edgeIndex'
import { useCanvasStore } from '../store'

export function useEdgeIndex(): EdgeIndex | null {
  return useCanvasStore((s) => (s.parseResult ? getEdgeIndex(s.parseResult.graph) : null))
}
