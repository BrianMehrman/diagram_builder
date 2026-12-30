/**
 * CitySky Sub-Orchestrator
 *
 * Renders sky-level city elements: dependency edges between buildings.
 *
 * OverheadWire arcs (rooftop-anchored, calls=solid, composes=dashed) with GroundShadow
 * projections. Gated by edgeTierVisibility.crossDistrict.
 *
 * Extracted from CityView as part of Epic 10, Story 10-3.
 * Updated in Story 10-17 to wire SkyEdge + GroundShadow.
 * Updated in Story 11-11 to replace SkyEdge with OverheadWire.
 */

import { OverheadWire } from '../../components/OverheadWire'
import { GroundShadow } from '../../components/GroundShadow'
import { useFocusNodeId } from '../../hooks/useFocusNodeId'
import { EdgeTypeLabel } from './EdgeTypeLabel'
import { getNodeRooftopY, useOverheadEdges } from './useOverheadEdges'
import type { IVMGraph } from '../../../../shared/types'

interface CitySkyProps {
  graph: IVMGraph
}

export function CitySky({ graph }: CitySkyProps) {
  const { edges, positions, nodeMap, highlightOf } = useOverheadEdges(graph)
  const focusNodeId = useFocusNodeId()

  return (
    <>
      {/* Dependency edges between buildings */}
      {edges.map((edge) => {
        const srcPos = positions.get(edge.source)
        const tgtPos = positions.get(edge.target)
        if (!srcPos || !tgtPos) return null

        const sourceHeight = getNodeRooftopY(nodeMap.get(edge.source))
        const targetHeight = getNodeRooftopY(nodeMap.get(edge.target))
        return (
          <group key={edge.id}>
            <OverheadWire
              sourcePosition={srcPos}
              targetPosition={tgtPos}
              sourceHeight={sourceHeight}
              targetHeight={targetHeight}
              edgeType={edge.type}
              highlight={highlightOf(edge)}
            />
            <GroundShadow edge={edge} sourcePosition={srcPos} targetPosition={tgtPos} />
            {(edge.source === focusNodeId || edge.target === focusNodeId) && (
              <EdgeTypeLabel
                type={edge.type}
                position={[
                  (srcPos.x + tgtPos.x) / 2,
                  Math.max(sourceHeight, targetHeight) + 2,
                  (srcPos.z + tgtPos.z) / 2,
                ]}
              />
            )}
          </group>
        )
      })}
    </>
  )
}
