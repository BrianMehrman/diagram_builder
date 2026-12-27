/**
 * Flies to the node a double-click asked for. The place comes from the layout; a method has none
 * and the flight finds the class that holds it (as for search and the mini map). A node with no
 * place at all gets no flight, and the request is cleared either way.
 */

import { useEffect } from 'react'
import { useCanvasStore } from '../canvas/store'
import type { Position3D } from '../../shared/types'

export function usePendingFlyTo(flyToNode: (nodeId: string, position?: Position3D) => void): void {
  const pendingFlyToNodeId = useCanvasStore((s) => s.pendingFlyToNodeId)
  const requestFlyToNode = useCanvasStore((s) => s.requestFlyToNode)

  useEffect(() => {
    if (!pendingFlyToNodeId) return
    flyToNode(pendingFlyToNodeId, useCanvasStore.getState().layoutPositions.get(pendingFlyToNodeId))
    requestFlyToNode(null)
  }, [pendingFlyToNodeId, flyToNode, requestFlyToNode])
}
