/**
 * AbstractBuilding Component
 *
 * Semi-transparent cone building with dashed edge lines.
 * Supports per-method visibility-colored floor bands via vertex coloring.
 */

import { useState, useMemo } from 'react'
import * as THREE from 'three'
import { BuildingLabel } from './BuildingLabel'
import { useCanvasStore } from '../../store'
import { useWall } from '../../interior/useWall'
import { useDispose } from '../../hooks/useDispose'
import { getBuildingConfig } from '../buildingGeometry'
import {
  getDirectoryFromLabel,
  getDirectoryColor,
  BASE_CLASS_EMISSIVE,
} from '../../views/colorUtils'
import { getNodeFocusOpacity } from '../../views/focusUtils'
import { sortMethodsByVisibility } from '../../views/methodUtils'
import { getFloorCount, applyFloorBandColors, getBandCount, selectionGlow } from './floorBandUtils'
import { useTransitMapStyle } from '../../hooks/useTransitMapStyle'
import { useFocusedConnections } from '../../hooks/useFocusedConnections'
import { useFocusNodeId } from '../../hooks/useFocusNodeId'
import type { ClassBuildingProps } from './types'
import { LabelText } from '../labels/LabelText'

export function AbstractBuilding({
  node,
  position,
  methods,
  encodingOptions,
  isBaseClass,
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
  const config = useMemo(() => getBuildingConfig(node, encodingOptions), [node, encodingOptions])
  const { width, height } = config.geometry
  const directory = getDirectoryFromLabel(node.metadata.label)
  const color = getDirectoryColor(directory)
  const fileName = (node.metadata.label ?? node.id).split('/').pop() ?? node.id

  // Sort methods by visibility: public (bottom) → protected → private (top)
  const sortedMethods = useMemo(
    () => (methods && methods.length > 0 ? sortMethodsByVisibility(methods) : methods),
    [methods]
  )

  const methodCount = getBandCount(node, sortedMethods)
  const floorCount = getFloorCount(methodCount > 0 ? methodCount : undefined)

  const geometry = useMemo(() => {
    let geo: THREE.BufferGeometry = new THREE.ConeGeometry(width / 2, height, 32, floorCount)

    if (methodCount > 0) {
      // A floor without a method node (interface, older graph) gets the default colour
      const visibilities = (sortedMethods ?? []).map(
        (m) => m.metadata?.properties?.visibility as string | undefined
      )
      // The result is the geometry to use and dispose, the one given is disposed here
      geo = applyFloorBandColors(geo, floorCount, visibilities, height)
    }

    return geo
  }, [width, height, floorCount, methodCount, sortedMethods])
  useDispose(geometry)

  const hasFloorBands = methodCount > 0
  const wall = useWall(node.id)
  const glow = selectionGlow(hasFloorBands, color, 0.3)

  // Dashed line material for abstract class edges
  const dashedMaterial = useMemo(() => {
    const mat = new THREE.LineDashedMaterial({
      color: isSelected ? '#ffffff' : color,
      dashSize: 0.3,
      gapSize: 0.15,
      linewidth: 1,
    })
    return mat
  }, [color, isSelected])
  useDispose(dashedMaterial)

  // Edge geometry from cone
  const edgeGeometry = useMemo(() => {
    const cone = new THREE.ConeGeometry(width / 2, height, 32)
    const edges = new THREE.EdgesGeometry(cone)
    return edges
  }, [width, height])
  useDispose(edgeGeometry)

  return (
    <group position={[position.x, position.y, position.z]}>
      {/* Semi-transparent fill with vertex colors */}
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
          color={hasFloorBands ? '#ffffff' : color}
          vertexColors={hasFloorBands}
          opacity={
            (isFocusMode
              ? focusOpacity
              : transitStyle.transparent
                ? transitStyle.opacity
                : config.material.opacity) * wall.opacity
          }
          key={String(wall.isFading)}
          transparent={
            isFocusMode || transitStyle.transparent || config.material.transparent || wall.isFading
          }
          depthWrite={!wall.isFading}
          emissive={
            hovered
              ? '#f59e0b'
              : isSelected
                ? glow.color
                : isBaseClass
                  ? BASE_CLASS_EMISSIVE
                  : '#000000'
          }
          emissiveIntensity={hovered ? 0.4 : isSelected ? glow.intensity : isBaseClass ? 0.15 : 0}
          roughness={config.material.roughness}
          metalness={config.material.metalness}
        />
      </mesh>

      {/* Dashed edge lines */}
      <primitive
        object={new THREE.LineSegments(edgeGeometry, dashedMaterial)}
        position={[0, height / 2, 0]}
        onUpdate={(self: THREE.LineSegments) => self.computeLineDistances()}
      />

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
        color="#94a3b8"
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
