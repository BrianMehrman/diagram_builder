import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../../store'
import { useFocusNodeId } from '../../hooks/useFocusNodeId'
import { classifyEdgeRouting, isEdgeVisibleForLod } from '../../views/wireUtils'
import { getContainmentHeight, getBuildingHeight, KIOSK_HEIGHT } from '../../views/heightUtils'
import { useCityLayout } from './useCityLayout'
import { useCityFiltering } from './useCityFiltering'
import type { IVMEdge, IVMGraph, IVMNode, Position3D } from '../../../../shared/types'

/** Compute rooftop Y for a node so overhead edges start and end at the correct height. */
export function getNodeRooftopY(node: IVMNode | undefined): number {
  if (!node) return 0
  if (
    node.type === 'class' ||
    (node.metadata.properties?.isAbstract as boolean | undefined) ||
    node.type === 'interface'
  ) {
    return getContainmentHeight((node.metadata.properties?.methodCount as number | undefined) ?? 0)
  }
  if (node.type === 'function') {
    return KIOSK_HEIGHT
  }
  return getBuildingHeight(node.metadata.properties?.depth as number | undefined)
}

export interface OverheadEdges {
  /** The same list as before while the same edges are visible, also when the camera moves */
  edges: IVMEdge[]
  positions: Map<string, Position3D>
  nodeMap: Map<string, IVMNode>
}

/**
 * The edges to draw above the ground, for every skin: calls and composition, when the
 * cross-district toggle is on and the camera is near. A selected node shows all of its edges.
 */
export function useOverheadEdges(graph: IVMGraph): OverheadEdges {
  const { positions, districts } = useCityLayout()
  const { visibleEdges, nodeMap } = useCityFiltering(graph, positions, districts)

  const focusNodeId = useFocusNodeId()
  const edges = useCanvasStore(
    useShallow(({ citySettings, lodLevel, camera }) =>
      visibleEdges.filter(({ type, source, target }) => {
        const isOfSelected =
          focusNodeId !== null && (source === focusNodeId || target === focusNodeId)
        const isOverhead =
          classifyEdgeRouting(type) === 'overhead' && citySettings.edgeTierVisibility.crossDistrict
        if (!isOfSelected && !isOverhead) return false
        return isEdgeVisibleForLod(
          source,
          target,
          focusNodeId,
          lodLevel,
          positions.get(source),
          positions.get(target),
          camera.position
        )
      })
    )
  )
  return { edges, positions, nodeMap }
}
