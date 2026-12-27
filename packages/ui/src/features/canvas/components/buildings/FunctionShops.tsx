/**
 * FunctionShops Component
 *
 * Draws every function kiosk in the city with a few draw calls. Looks and behaves like
 * FunctionShop, which draws a single kiosk; labels come from NearbyLabels.
 */

import { useMemo, useState } from 'react'
import * as THREE from 'three'
import { useCanvasStore } from '../../store'
import { InstancedBatch, type BatchInstance } from '../InstancedBatch'
import { useXRayWall } from '../../hooks/useXRayWall'
import { useTransitMapStyle } from '../../hooks/useTransitMapStyle'
import { useFocusedConnections } from '../../hooks/useFocusedConnections'
import {
  KIOSK_AWNING_OVERHANG,
  KIOSK_AWNING_THICKNESS,
  KIOSK_DEPTH,
  KIOSK_HEIGHT,
  KIOSK_WIDTH,
} from '../../views/heightUtils'
import { KIOSK_AWNING_COLOR, KIOSK_COLOR, KIOSK_HOVER_COLOR } from './kioskColors'
import {
  groupFunctionShops,
  type FunctionShopGroup,
  type FunctionShopItem,
} from './functionShopGroups'
import type { IVMGraph } from '../../../../shared/types'

const BOX = new THREE.BoxGeometry(1, 1, 1)
const AWNING_SCALE: BatchInstance['scale'] = [
  KIOSK_WIDTH + KIOSK_AWNING_OVERHANG * 2,
  KIOSK_AWNING_THICKNESS,
  KIOSK_DEPTH + KIOSK_AWNING_OVERHANG * 2,
]
const AWNING_Y = KIOSK_HEIGHT * 0.8 + KIOSK_AWNING_THICKNESS / 2

interface FunctionShopsProps {
  shops: FunctionShopItem[]
  graph: IVMGraph
}

export function FunctionShops({ shops, graph }: FunctionShopsProps) {
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId)
  const { opacity } = useTransitMapStyle()
  const { directNodeIds, secondHopNodeIds } = useFocusedConnections(graph)

  const groups = useMemo(
    () => groupFunctionShops(shops, selectedNodeId, directNodeIds, secondHopNodeIds, opacity),
    [shops, selectedNodeId, directNodeIds, secondHopNodeIds, opacity]
  )

  return (
    <>
      {groups.map((group) => (
        <ShopGroup key={`${group.opacity}-${group.isSelected}`} group={group} />
      ))}
    </>
  )
}

function ShopGroup({
  group: { shops, opacity: groupOpacity, isSelected },
}: {
  group: FunctionShopGroup
}) {
  const opacity = groupOpacity * useXRayWall()
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const selectNode = useCanvasStore((s) => s.selectNode)
  const setHoveredNode = useCanvasStore((s) => s.setHoveredNode)
  const requestFlyToNode = useCanvasStore((s) => s.requestFlyToNode)

  const bodies = useMemo(
    () =>
      shops.map(
        ({ id, position: { x, y, z } }): BatchInstance => ({
          id,
          position: [x, y + KIOSK_HEIGHT / 2, z],
          scale: [KIOSK_WIDTH, KIOSK_HEIGHT, KIOSK_DEPTH],
          color: id === hoveredId ? KIOSK_HOVER_COLOR : KIOSK_COLOR,
        })
      ),
    [shops, hoveredId]
  )
  const awnings = useMemo(
    () =>
      shops.map(
        ({ id, position: { x, y, z } }): BatchInstance => ({
          id,
          position: [x, y + AWNING_Y, z],
          scale: AWNING_SCALE,
          color: KIOSK_AWNING_COLOR,
        })
      ),
    [shops]
  )

  const handleHover = (id: string | null) => {
    setHoveredId(id)
    setHoveredNode(id)
  }

  return (
    <>
      <InstancedBatch
        geometry={BOX}
        instances={bodies}
        onSelect={selectNode}
        onOpen={requestFlyToNode}
        onHover={handleHover}
      >
        <meshStandardMaterial
          emissive={isSelected ? KIOSK_COLOR : '#000000'}
          emissiveIntensity={isSelected ? 0.4 : 0}
          roughness={0.5}
          metalness={0.2}
          opacity={opacity}
          key={String(opacity < 1)}
          transparent={opacity < 1}
          depthWrite={opacity >= 1}
        />
      </InstancedBatch>
      <InstancedBatch geometry={BOX} instances={awnings}>
        <meshStandardMaterial
          roughness={0.8}
          opacity={opacity}
          key={String(opacity < 1)}
          transparent={opacity < 1}
          depthWrite={opacity >= 1}
        />
      </InstancedBatch>
    </>
  )
}
