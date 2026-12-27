/**
 * Plants Component
 *
 * Draws all plants of the garden with a few draw calls: two for each opacity in use, one for
 * the wood and one for leaves, soil and stones.
 */

import { useMemo, useState } from 'react'
import * as THREE from 'three'
import { InstancedBatch, type BatchInstance } from '../../components/InstancedBatch'
import { groupFunctionShops } from '../../components/buildings/functionShopGroups'
import { useFocusedConnections } from '../../hooks/useFocusedConnections'
import { useTransitMapStyle } from '../../hooks/useTransitMapStyle'
import { useCanvasStore } from '../../store'
import { computeXRayWallOpacity } from '../../xrayUtils'
import type { IVMGraph } from '../../../../shared/types'
import type { PlantItem } from './plantItems'

/** Both are 1 in radius; a limb is also 1 long, and open: its ends are in the ground or in leaves */
const LIMB = new THREE.CylinderGeometry(0.68, 1, 1, 6, 1, true)
const CLUMP = new THREE.IcosahedronGeometry(1, 1)
const HOVER_COLOR = '#fbbf24'

const highlight = (parts: BatchInstance[], id: string | null) =>
  id === null
    ? parts
    : parts.map((part) => (part.id === id ? { ...part, color: HOVER_COLOR } : part))

interface PlantsProps {
  plants: PlantItem[]
  graph: IVMGraph
}

export function Plants({ plants, graph }: PlantsProps) {
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId)
  const { opacity } = useTransitMapStyle()
  const { directNodeIds, secondHopNodeIds } = useFocusedConnections(graph)

  const groups = useMemo(() => {
    const byOpacity = new Map<number, PlantItem[]>()
    for (const plant of plants) {
      const group = byOpacity.get(plant.opacity)
      if (group) group.push(plant)
      else byOpacity.set(plant.opacity, [plant])
    }
    return [...byOpacity].flatMap(([own, items]) =>
      groupFunctionShops(items, selectedNodeId, directNodeIds, secondHopNodeIds, opacity).map(
        (group) => ({
          key: `${own}-${group.opacity}-${group.isSelected}`,
          items: group.shops,
          opacity: own * group.opacity,
          isSelected: group.isSelected,
        })
      )
    )
  }, [plants, selectedNodeId, directNodeIds, secondHopNodeIds, opacity])

  return (
    <group name="plants">
      {groups.map(({ key, ...group }) => (
        <PlantGroup key={key} {...group} />
      ))}
    </group>
  )
}

interface PlantGroupProps {
  items: PlantItem[]
  opacity: number
  isSelected: boolean
}

function PlantGroup({ items, opacity, isSelected }: PlantGroupProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const selectNode = useCanvasStore((s) => s.selectNode)
  const setHoveredNode = useCanvasStore((s) => s.setHoveredNode)
  const requestFlyToNode = useCanvasStore((s) => s.requestFlyToNode)
  // X-ray looks through the leaves at the branches
  const leafOpacity =
    opacity * useCanvasStore((s) => computeXRayWallOpacity(s.isXRayMode, s.xrayOpacity))

  const limbs = useMemo(() => items.flatMap((plant) => plant.limbs), [items])
  const clumps = useMemo(() => items.flatMap((plant) => plant.clumps), [items])
  // Without leaves, the wood shows that the pointer is on the plant
  const isBareHovered = hoveredId !== null && !clumps.some(({ id }) => id === hoveredId)
  const drawnLimbs = useMemo(
    () => highlight(limbs, isBareHovered ? hoveredId : null),
    [limbs, isBareHovered, hoveredId]
  )
  const drawnClumps = useMemo(() => highlight(clumps, hoveredId), [clumps, hoveredId])

  const batch = (geometry: THREE.BufferGeometry, instances: BatchInstance[], alpha: number) => (
    <InstancedBatch
      geometry={geometry}
      instances={instances}
      onSelect={selectNode}
      onOpen={requestFlyToNode}
      onHover={(id) => {
        setHoveredId(id)
        setHoveredNode(id)
      }}
    >
      <meshStandardMaterial
        roughness={0.85}
        flatShading
        emissive={isSelected ? '#facc15' : '#000000'}
        emissiveIntensity={isSelected ? 0.2 : 0}
        opacity={alpha}
        transparent={alpha < 1}
      />
    </InstancedBatch>
  )

  return (
    <>
      {batch(LIMB, drawnLimbs, opacity)}
      {batch(CLUMP, drawnClumps, leafOpacity)}
    </>
  )
}
