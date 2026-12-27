/**
 * RightColumn Component
 *
 * What stands on the right of the canvas: the details of the selected node, and the minimap
 * under them. One column, so that they share the height and never cover each other: the details
 * scroll when there is not enough room. It moves aside while the Tools panel is open.
 */

import { NodeDetails } from '../canvas'
import { MiniMap } from '../minimap'
import { useUIStore } from '../../shared/stores/uiStore'
import type { IVMNode } from '../../shared/types'

interface RightColumnProps {
  nodes: IVMNode[]
}

export function RightColumn({ nodes }: RightColumnProps) {
  const isToolsOpen = useUIStore((state) => state.isRightPanelOpen)

  return (
    // Starts below the map button. The empty part of the column lets clicks through to the canvas.
    <div
      className={`absolute top-16 bottom-4 z-20 w-80 flex flex-col items-end justify-between gap-3 pointer-events-none transition-[right] duration-300 ${
        isToolsOpen ? 'right-[336px]' : 'right-4'
      }`}
      data-testid="right-column"
    >
      <NodeDetails nodes={nodes} className="pointer-events-auto" />
      <MiniMap nodes={nodes} className="w-64 shrink-0 mt-auto pointer-events-auto" />
    </div>
  )
}
