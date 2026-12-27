/**
 * SmallBuildings Component
 *
 * Draws all variables, enums and interfaces without methods with a few draw calls. A repository
 * has hundreds of them. They look like VariableCrate, EnumCrate and InterfaceBuilding, which
 * draw a single one; labels come from NearbyLabels.
 */

import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import type { IVMGraph, IVMNode } from '../../../../shared/types'
import { useFocusedConnections } from '../../hooks/useFocusedConnections'
import { useXRayWall } from '../../hooks/useXRayWall'
import { useTransitMapStyle } from '../../hooks/useTransitMapStyle'
import { useCanvasStore } from '../../store'
import { getDirectoryColor, getDirectoryFromLabel } from '../../views/colorUtils'
import { getBuildingConfig } from '../buildingGeometry'
import { InstancedBatch, type BatchInstance } from '../InstancedBatch'
import { groupFunctionShops } from './functionShopGroups'
import {
  buildEdgeLines,
  type SmallBuildingItem,
  type SmallBuildingKind,
} from './smallBuildingUtils'

const HOVER_COLOR = '#f59e0b'

interface Look {
  /** One wide, deep and high, around the origin */
  geometry: THREE.BufferGeometry
  color: (node: IVMNode) => string
  /** Lines along the edges: the color, or null for the color of the building */
  edges?: { color: string | null }
}

const crate = new THREE.CylinderGeometry(0.5, 0.5, 1, 6)
const tower = new THREE.CylinderGeometry(0.5, 0.5, 1, 8)
const LOOKS: Record<SmallBuildingKind, Look> = {
  variable: { geometry: new THREE.SphereGeometry(0.5, 16, 10), color: () => '#8B6914' },
  enum: { geometry: crate, color: () => '#7c3aed', edges: { color: '#a78bfa' } },
  interface: {
    geometry: tower,
    color: (node) => getDirectoryColor(getDirectoryFromLabel(node.metadata.label)),
    edges: { color: null },
  },
}

interface SmallBuildingsProps {
  kind: SmallBuildingKind
  items: SmallBuildingItem[]
  graph: IVMGraph
}

export function SmallBuildings({ kind, items, graph }: SmallBuildingsProps) {
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId)
  const { opacity } = useTransitMapStyle()
  const { directNodeIds, secondHopNodeIds } = useFocusedConnections(graph)

  const groups = useMemo(
    () => groupFunctionShops(items, selectedNodeId, directNodeIds, secondHopNodeIds, opacity),
    [items, selectedNodeId, directNodeIds, secondHopNodeIds, opacity]
  )

  return (
    <>
      {groups.map((group) => (
        <BuildingGroup
          key={`${group.opacity}-${group.isSelected}`}
          kind={kind}
          items={group.shops}
          opacity={group.opacity}
          isSelected={group.isSelected}
        />
      ))}
    </>
  )
}

function BuildingGroup({
  kind,
  items,
  opacity,
  isSelected,
}: {
  kind: SmallBuildingKind
  items: SmallBuildingItem[]
  opacity: number
  isSelected: boolean
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const selectNode = useCanvasStore((s) => s.selectNode)
  const setHoveredNode = useCanvasStore((s) => s.setHoveredNode)
  const requestFlyToNode = useCanvasStore((s) => s.requestFlyToNode)
  const { geometry, color, edges } = LOOKS[kind]
  const xray = useXRayWall()

  const buildings = useMemo(
    () =>
      items.map(({ id, node, position: { x, y, z }, encodingOptions }): BatchInstance => {
        const { width, height, depth } = getBuildingConfig(node, encodingOptions).geometry
        return {
          id,
          position: [x, y + height / 2, z],
          scale: [width, height, depth],
          color: color(node),
        }
      }),
    [items, color]
  )
  const instances = useMemo(
    () => buildings.map((b) => (b.id === hoveredId ? { ...b, color: HOVER_COLOR } : b)),
    [buildings, hoveredId]
  )

  const [first] = items
  if (!first) return null
  const { material } = getBuildingConfig(first.node)
  const drawnOpacity = opacity * material.opacity * xray

  return (
    <>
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
          emissive={isSelected ? color(first.node) : '#000000'}
          emissiveIntensity={isSelected ? 0.3 : 0}
          roughness={material.roughness}
          metalness={material.metalness}
          opacity={drawnOpacity}
          key={String(drawnOpacity < 1)}
          transparent={drawnOpacity < 1}
          depthWrite={xray >= 1}
        />
      </InstancedBatch>
      {edges && (
        <EdgeLines
          geometry={geometry}
          buildings={buildings}
          color={isSelected ? '#ffffff' : edges.color}
          opacity={opacity}
        />
      )}
    </>
  )
}

/** The edges of all buildings as one object. `color` null: each has the color of its building. */
function EdgeLines({
  geometry,
  buildings,
  color,
  opacity,
}: {
  geometry: THREE.BufferGeometry
  buildings: BatchInstance[]
  color: string | null
  opacity: number
}) {
  const lines = useMemo(
    () => buildEdgeLines(geometry, buildings, color),
    [geometry, buildings, color]
  )
  useEffect(() => () => lines.dispose(), [lines])

  return (
    <lineSegments geometry={lines}>
      <lineBasicMaterial vertexColors opacity={opacity} transparent={opacity < 1} />
    </lineSegments>
  )
}
