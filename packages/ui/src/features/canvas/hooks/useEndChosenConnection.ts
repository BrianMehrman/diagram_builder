import { useEffect } from 'react'
import { useCanvasStore } from '../store'
import { useEdgeFilterStore } from '../edgeFilterStore'

/**
 * Ends the chosen connection when the selection moves away from its source: Escape, a click,
 * or a graph without the node. Selecting the source again does not bring it back. It also ends
 * when the city goes away, since nothing would listen to the selection.
 */
export function useEndChosenConnection(): void {
  useEffect(() => {
    function endUnlessSource(selectedNodeId: string | null): void {
      const { chosen, chooseConnection } = useEdgeFilterStore.getState()
      if (chosen && chosen.source !== selectedNodeId) chooseConnection(null)
    }
    // The selection may have moved while nothing listened
    endUnlessSource(useCanvasStore.getState().selectedNodeId)
    const unsubscribe = useCanvasStore.subscribe(({ selectedNodeId }, previous) => {
      if (selectedNodeId !== previous.selectedNodeId) endUnlessSource(selectedNodeId)
    })
    return () => {
      unsubscribe()
      useEdgeFilterStore.getState().chooseConnection(null)
    }
  }, [])
}
