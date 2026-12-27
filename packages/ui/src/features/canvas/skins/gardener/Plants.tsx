/**
 * Plants Component
 *
 * Draws all plants of the garden with a few draw calls: two for each opacity in use, one for
 * the wood and one for leaves, soil and stones.
 *
 * A plant near the camera is taken out of these batches (its instances shrink to nothing, the
 * others are not touched) and drawn by itself, so that its leaves can fade to show the clusters
 * of its interior. It looks the same as before until the fade begins.
 */

import { useMemo, useState } from 'react'
import * as THREE from 'three'
import { InstancedBatch, type BatchInstance } from '../../components/InstancedBatch'
import { groupFunctionShops } from '../../components/buildings/functionShopGroups'
import { useFocusedConnections } from '../../hooks/useFocusedConnections'
import { useTransitMapStyle } from '../../hooks/useTransitMapStyle'
import { isWallClickThrough } from '../../interior/membraneCrossFade'
import { useMembrane } from '../../interior/membraneStore'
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

  // The few near the camera. Their fade moves in steps, and only they draw again for it.
  const near = useMembrane((state) => state.shown)
  const fades = useMembrane((state) => state.fades)
  const nearPlants = useMemo(() => plants.filter(({ id }) => near.has(id)), [plants, near])
  const nearGroups = useMemo(
    () =>
      nearPlants.flatMap((plant) =>
        groupFunctionShops([plant], selectedNodeId, directNodeIds, secondHopNodeIds, opacity).map(
          (group) => ({
            key: plant.id,
            items: group.shops,
            opacity: plant.opacity * group.opacity,
            isSelected: group.isSelected,
            wall: fades.get(plant.id)?.wall ?? 1,
          })
        )
      ),
    [nearPlants, selectedNodeId, directNodeIds, secondHopNodeIds, opacity, fades]
  )

  return (
    <group name="plants">
      {groups.map(({ key, ...group }) => (
        <PlantGroup key={key} {...group} hidden={near} />
      ))}
      {nearGroups.map(({ key, ...group }) => (
        <PlantGroup key={`near-${key}`} {...group} />
      ))}
    </group>
  )
}

/** The least a plant's wood keeps of its opacity while its inside shows, so the plant stays in view */
const WOOD_REST = 0.3

interface PlantGroupProps {
  items: PlantItem[]
  opacity: number
  isSelected: boolean
  /** Ids of plants that are drawn on their own now */
  hidden?: ReadonlySet<string>
  /** How much of its leaves a plant on its own has left, 0 to 1 */
  wall?: number
}

function PlantGroup({ items, opacity, isSelected, hidden, wall }: PlantGroupProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const selectNode = useCanvasStore((s) => s.selectNode)
  const setHoveredNode = useCanvasStore((s) => s.setHoveredNode)
  const requestFlyToNode = useCanvasStore((s) => s.requestFlyToNode)
  // X-ray looks through the leaves at the branches. A plant on its own is told how much is left.
  const xrayFactor = useCanvasStore((s) => computeXRayWallOpacity(s.isXRayMode, s.xrayOpacity))
  const leafOpacity = opacity * (wall ?? xrayFactor)
  const isFading = wall !== undefined && wall < 1
  const woodOpacity = wall !== undefined && wall < 1 ? opacity * Math.max(wall, WOOD_REST) : opacity

  const limbs = useMemo(() => items.flatMap((plant) => plant.limbs), [items])
  const clumps = useMemo(() => items.flatMap((plant) => plant.clumps), [items])
  // Without leaves, the wood shows that the pointer is on the plant
  const isBareHovered = hoveredId !== null && !clumps.some(({ id }) => id === hoveredId)
  const drawnLimbs = useMemo(
    () => highlight(limbs, isBareHovered ? hoveredId : null),
    [limbs, isBareHovered, hoveredId]
  )
  const drawnClumps = useMemo(() => highlight(clumps, hoveredId), [clumps, hoveredId])

  const batch = (
    geometry: THREE.BufferGeometry,
    instances: BatchInstance[],
    alpha: number,
    isFaded = false
  ) => (
    <InstancedBatch
      geometry={geometry}
      instances={instances}
      {...(hidden && { hidden })}
      {...(wall !== undefined && { inert: isWallClickThrough(wall) })}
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
        key={String(alpha < 1)}
        transparent={alpha < 1}
        // A faded plant must not hide the clusters inside it
        depthWrite={!isFaded}
      />
    </InstancedBatch>
  )

  return (
    <>
      {/* The wood of a plant that shows its inside fades too: it must not hide the names in it */}
      {batch(LIMB, drawnLimbs, woodOpacity, isFading)}
      {batch(CLUMP, drawnClumps, leafOpacity, isFading)}
    </>
  )
}
