import { useCallback, useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../../store'
import { useFocusNodeId } from '../../hooks/useFocusNodeId'
import { useEdgeFilter, useIsChosenEdge } from '../../hooks/useEdgeFilter'
import { useFarCallCount } from '../../hooks/useEdgeCounts'
import { useEdgeFilterStore } from '../../edgeFilterStore'
import { isNarrowFilter } from '../../edgeFilter'
import { useEdgeIndex } from '../../hooks/useEdgeIndex'
import { callHighlight } from '../../hooks/callHighlight'
import { methodsByParent } from '../../interior/methodIndex'
import { classifyEdgeRouting, isEdgeVisibleForLod, type WireHighlight } from '../../views/wireUtils'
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
  /**
   * How a drawn edge looks for the chosen connection, else for the selected method or class;
   * one answer for every skin
   */
  highlightOf: (edge: IVMEdge) => WireHighlight
}

/**
 * The edges to draw above the ground, for every skin: calls and composition, when the camera
 * is near. A selected node shows its edges of every type. Nothing the edge filter hides is drawn.
 * A narrow filter shows its calls also from far away.
 */
export function useOverheadEdges(graph: IVMGraph): OverheadEdges {
  const { positions, districts } = useCityLayout()
  const { visibleEdges, nodeMap } = useCityFiltering(graph, positions, districts)

  const passesFilter = useEdgeFilter(graph)
  const filteredEdges = useMemo(
    () => visibleEdges.filter(passesFilter),
    [visibleEdges, passesFilter]
  )

  const filter = useEdgeFilterStore((s) => s.filter)
  const farCalls = useFarCallCount()
  const isNarrow = farCalls !== null && isNarrowFilter(filter, farCalls)

  const focusNodeId = useFocusNodeId()
  const edges = useCanvasStore(
    useShallow(({ lodLevel, camera }) =>
      filteredEdges.filter(({ type, source, target }) => {
        const isOfSelected =
          focusNodeId !== null && (source === focusNodeId || target === focusNodeId)
        if (!isOfSelected && classifyEdgeRouting(type) !== 'overhead') return false
        // Only the distance rule is lifted: at LOD 1 nothing is drawn
        if (isNarrow && type === 'calls' && lodLevel >= 2) return true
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

  // The calls are in the full graph, the drawn edges are aggregated: see callHighlight
  const fullGraph = useCanvasStore((s) => s.parseResult?.graph)
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId)
  const edgeIndex = useEdgeIndex()
  const highlight = useMemo(
    () =>
      fullGraph && edgeIndex
        ? callHighlight(fullGraph, edgeIndex, methodsByParent(fullGraph), selectedNodeId)
        : null,
    [fullGraph, edgeIndex, selectedNodeId]
  )
  const isCallOfSelected = useCallback(
    ({ id, source, target }: IVMEdge): boolean =>
      highlight !== null &&
      (highlight.edgeIds.has(id) || highlight.pairs.has(`${source}->${target}`)),
    [highlight]
  )
  // A chosen connection stands out alone. One inside a class has no line: the calls count then.
  const isChosen = useIsChosenEdge()
  const isChoiceDrawn = useMemo(() => filteredEdges.some(isChosen), [filteredEdges, isChosen])
  const isHighlighted = isChoiceDrawn ? isChosen : isCallOfSelected
  // Nothing is dimmed when the filter leaves no highlighted edge to set it against
  const hasHighlight = useMemo(
    () => filteredEdges.some(isHighlighted),
    [filteredEdges, isHighlighted]
  )
  const highlightOf = useCallback(
    (edge: IVMEdge): WireHighlight => {
      if (!hasHighlight) return 'default'
      return isHighlighted(edge) ? 'highlighted' : 'dimmed'
    },
    [hasHighlight, isHighlighted]
  )
  return { edges, positions, nodeMap, highlightOf }
}
