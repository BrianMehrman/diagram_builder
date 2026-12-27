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
import { getBuildingConfig } from '../buildingGeometry'
import {
  getDirectoryFromLabel,
  getDirectoryColor,
  BASE_CLASS_EMISSIVE,
} from '../../views/colorUtils'
import { getLodTransition } from '../../views/heightUtils'
import { getNodeFocusOpacity } from '../../views/focusUtils'
import { sortMethodsByVisibility } from '../../views/methodUtils'
import { getFloorCount, applyFloorBandColors, getMethodCount } from './floorBandUtils'
import { FloorLabels } from './FloorLabels'
import { MethodRoom } from './MethodRoom'
import { calculateRoomLayout } from './roomLayout'
import { useTransitMapStyle } from '../../hooks/useTransitMapStyle'
import { useFocusedConnections } from '../../hooks/useFocusedConnections'
import type { ClassBuildingProps } from './types'
import { LabelText } from '../labels/LabelText'

export function AbstractBuilding({
  node,
  position,
  methods,
  lodLevel,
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
  const { directNodeIds, secondHopNodeIds } = useFocusedConnections(graph)
  const isFocusMode = selectedNodeId !== null
  const focusOpacity = getNodeFocusOpacity(node.id, selectedNodeId, directNodeIds, secondHopNodeIds)

  const isSelected = selectedNodeId === node.id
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

  const methodCount = sortedMethods?.length ?? getMethodCount(node)
  const floorCount = getFloorCount(methodCount > 0 ? methodCount : undefined)

  const geometry = useMemo(() => {
    const geo = new THREE.ConeGeometry(width / 2, height, 32, floorCount)

    if (methodCount > 0) {
      const visibilities: Array<string | undefined> =
        sortedMethods && sortedMethods.length > 0
          ? sortedMethods.map((m) => m.metadata?.properties?.visibility as string | undefined)
          : ([] as Array<string | undefined>).concat(
              Array.from({ length: floorCount }, () => undefined)
            )
      applyFloorBandColors(geo, floorCount, visibilities, height)
    }

    return geo
  }, [width, height, floorCount, methodCount, sortedMethods])

  const hasFloorBands = methodCount > 0
  const currentLod = lodLevel ?? 2
  const { bandOpacity, roomOpacity, showRooms: lodShowRooms } = getLodTransition(currentLod)
  const showRooms = lodShowRooms && sortedMethods != null && sortedMethods.length > 0

  const roomPlacements = useMemo(() => {
    if (!sortedMethods || sortedMethods.length === 0) return []
    // Cone interior uses base width for both dimensions
    return calculateRoomLayout(sortedMethods.length, width, height, width)
  }, [sortedMethods, width, height])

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

  // Edge geometry from cone
  const edgeGeometry = useMemo(() => {
    const cone = new THREE.ConeGeometry(width / 2, height, 32)
    const edges = new THREE.EdgesGeometry(cone)
    return edges
  }, [width, height])

  return (
    <group position={[position.x, position.y, position.z]}>
      {/* Semi-transparent fill with vertex colors */}
      <mesh
        position={[0, height / 2, 0]}
        geometry={geometry}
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
            isFocusMode
              ? focusOpacity
              : showRooms
                ? bandOpacity *
                    (transitStyle.transparent ? transitStyle.opacity : config.material.opacity) +
                  (1 - bandOpacity) * 0.3
                : transitStyle.transparent
                  ? transitStyle.opacity
                  : config.material.opacity
          }
          transparent={
            isFocusMode || showRooms || transitStyle.transparent || config.material.transparent
          }
          emissive={
            hovered ? '#f59e0b' : isSelected ? color : isBaseClass ? BASE_CLASS_EMISSIVE : '#000000'
          }
          emissiveIntensity={hovered ? 0.4 : isSelected ? 0.3 : isBaseClass ? 0.15 : 0}
          roughness={config.material.roughness}
          metalness={config.material.metalness}
        />
      </mesh>

      {/* Method rooms — visible at LOD 3+ */}
      {showRooms && (
        <group position={[0, 0, 0]}>
          {roomPlacements.map((placement) => {
            const method = sortedMethods[placement.methodIndex]
            if (!method) return null
            return (
              <MethodRoom
                key={method.id}
                method={method}
                position={placement.position}
                size={placement.size}
                opacity={roomOpacity}
              />
            )
          })}
        </group>
      )}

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
      {sortedMethods && sortedMethods.length > 0 && (
        <FloorLabels
          methods={sortedMethods}
          totalHeight={height}
          buildingWidth={width}
          lodLevel={currentLod}
        />
      )}
    </group>
  )
}
