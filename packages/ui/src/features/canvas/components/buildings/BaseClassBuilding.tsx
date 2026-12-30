/**
 * BaseClassBuilding Component
 *
 * Visually distinct building for classes that are inherited by other classes.
 * Uses a warm sandstone/amber color palette and a wider footprint to communicate
 * "foundational, load-bearing" at city-level zoom (LOD 1-2).
 *
 * Supports the same method room rendering at LOD 3+ as ClassBuilding.
 */

import { useState, useMemo } from 'react'
import * as THREE from 'three'
import { BuildingLabel } from './BuildingLabel'
import { useCanvasStore } from '../../store'
import { useWall } from '../../interior/useWall'
import { useDispose } from '../../hooks/useDispose'
import { getBuildingConfig } from '../buildingGeometry'
import { BASE_CLASS_COLOR, BASE_CLASS_EMISSIVE } from '../../views/colorUtils'
import { getNodeFocusOpacity } from '../../views/focusUtils'
import { sortMethodsByVisibility } from '../../views/methodUtils'
import { getFloorCount, applyFloorBandColors, getBandCount, selectionGlow } from './floorBandUtils'
import { useTransitMapStyle } from '../../hooks/useTransitMapStyle'
import { useFocusedConnections } from '../../hooks/useFocusedConnections'
import { useFocusNodeId } from '../../hooks/useFocusNodeId'
import type { ClassBuildingProps } from './types'
import { LabelText } from '../labels/LabelText'

export function BaseClassBuilding({
  node,
  position,
  methods,
  encodingOptions,
  graph,
}: ClassBuildingProps) {
  const [hovered, setHovered] = useState(false)
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId)
  const selectNode = useCanvasStore((s) => s.selectNode)
  const setHoveredNode = useCanvasStore((s) => s.setHoveredNode)
  const requestFlyToNode = useCanvasStore((s) => s.requestFlyToNode)
  const transitStyle = useTransitMapStyle()
  const { focusNodeId, directNodeIds, secondHopNodeIds } = useFocusedConnections(graph)
  const isFocusMode = selectedNodeId !== null
  const focusOpacity = getNodeFocusOpacity(node.id, focusNodeId, directNodeIds, secondHopNodeIds)

  // A selected method lights the building of its class; the method stays the selected node
  const isSelected = useFocusNodeId() === node.id
  // Pass isBaseClass=true so the factory returns the wider footprint + stone material
  const config = useMemo(
    () => getBuildingConfig(node, encodingOptions, true),
    [node, encodingOptions]
  )
  const { width, height, depth } = config.geometry
  const fileName = (node.metadata.label ?? node.id).split('/').pop() ?? node.id

  // Sort methods: public (ground floor) → protected → private (top)
  const sortedMethods = useMemo(
    () => (methods && methods.length > 0 ? sortMethodsByVisibility(methods) : methods),
    [methods]
  )

  const methodCount = getBandCount(node, sortedMethods)
  const floorCount = getFloorCount(methodCount > 0 ? methodCount : undefined)

  const geometry = useMemo(() => {
    let geo: THREE.BufferGeometry = new THREE.BoxGeometry(width, height, depth, 1, floorCount, 1)

    if (methodCount > 0) {
      // A floor without a method node (interface, older graph) gets the default colour
      const visibilities = (sortedMethods ?? []).map(
        (m) => m.metadata?.properties?.visibility as string | undefined
      )
      // The result is the geometry to use and dispose, the one given is disposed here
      geo = applyFloorBandColors(geo, floorCount, visibilities, height)
    }

    return geo
  }, [width, height, depth, floorCount, methodCount, sortedMethods])
  useDispose(geometry)

  const hasFloorBands = methodCount > 0
  const wall = useWall(node.id)
  const glow = selectionGlow(hasFloorBands, BASE_CLASS_COLOR, 0.4)

  // Warm amber glow always present (even when not selected) — signals "foundational"
  const emissiveColor = hovered ? '#fbbf24' : isSelected ? glow.color : BASE_CLASS_EMISSIVE
  const emissiveIntensity = hovered ? 0.5 : isSelected ? glow.intensity : 0.15

  return (
    <group position={[position.x, position.y, position.z]}>
      <mesh
        position={[0, height / 2, 0]}
        geometry={geometry}
        raycast={wall.raycast}
        onClick={(e) => {
          e.stopPropagation()
          selectNode(node.id)
        }}
        onDoubleClick={(e) => {
          e.stopPropagation()
          requestFlyToNode(node.id)
        }}
        onPointerOver={() => {
          setHovered(true)
          setHoveredNode(node.id)
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          setHovered(false)
          setHoveredNode(null)
          document.body.style.cursor = 'auto'
        }}
      >
        <meshStandardMaterial
          color={hasFloorBands ? '#ffffff' : BASE_CLASS_COLOR}
          vertexColors={hasFloorBands}
          emissive={emissiveColor}
          emissiveIntensity={emissiveIntensity}
          roughness={config.material.roughness}
          metalness={config.material.metalness}
          opacity={(isFocusMode ? focusOpacity : transitStyle.opacity) * wall.opacity}
          key={String(wall.isFading)}
          transparent={isFocusMode || transitStyle.transparent || wall.isFading}
          depthWrite={!wall.isFading}
        />
      </mesh>

      {hovered && (
        <LabelText
          position={[0, height + 1.0, 0]}
          fontSize={0.25}
          color="#fbbf24"
          anchorX="center"
          anchorY="bottom"
          outlineWidth={0.01}
          outlineColor="#000000"
        >
          {methodCount} methods
        </LabelText>
      )}
      <BuildingLabel
        position={[0, height + 0.5, 0]}
        fontSize={0.35}
        color={BASE_CLASS_COLOR}
        anchorX="center"
        anchorY="bottom"
        outlineWidth={0.02}
        outlineColor="#000000"
      >
        {fileName}
      </BuildingLabel>
    </group>
  )
}
