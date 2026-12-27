/**
 * MethodRoom Component
 *
 * One method inside a class building: a shallow room on its own floor, colored by the kind of
 * method, with its name on the front. Clicking it picks the method, or the structure when the
 * method has no node (an interface). The faces show from both sides, so the room is still there
 * when the camera is inside it.
 */

import { useMemo, useState } from 'react'
import { Billboard } from '@react-three/drei'
import * as THREE from 'three'
import { useCanvasStore } from '../../store'
import type { InsideMethod } from '../../interior/insideMethods'
import { MARK_COLOR, methodColor, useIsMarked } from '../../interior/methodLook'
import { LabelText } from '../labels/LabelText'
import type { Box } from './roomLayout'

export interface MethodRoomProps {
  method: InsideMethod
  /** What a click, a double-click and the pointer mean: the method's node, else the structure */
  targetId: string
  /** Local to the middle of the structure's base */
  position: { x: number; y: number; z: number }
  size: Box
  /** How much of the interior shows, 0 to 1 */
  fade: number
}

const BOX = new THREE.BoxGeometry(1, 1, 1)
const BOX_EDGES = new THREE.EdgesGeometry(BOX)
/** Names are written on the front, a little in front of the room */
const LABEL_LIFT = 0.04
/** Names are drawn after everything translucent, so that nothing lies over them */
const LABEL_ORDER = 5

export function MethodRoom({ method, targetId, position, size, fade }: MethodRoomProps) {
  const [hovered, setHovered] = useState(false)
  const selectNode = useCanvasStore((s) => s.selectNode)
  const setHoveredNode = useCanvasStore((s) => s.setHoveredNode)
  const requestFlyToNode = useCanvasStore((s) => s.requestFlyToNode)
  const isMarked = useIsMarked(method.node?.id)

  const color = hovered || isMarked ? MARK_COLOR : methodColor(method)
  const scale = useMemo(
    (): [number, number, number] => [size.width, size.height, size.depth],
    [size]
  )

  return (
    <group position={[position.x, position.y, position.z]}>
      <mesh
        scale={scale}
        geometry={BOX}
        onClick={(e) => {
          e.stopPropagation()
          selectNode(targetId)
        }}
        onDoubleClick={(e) => {
          e.stopPropagation()
          requestFlyToNode(targetId)
        }}
        onPointerOver={(e) => {
          e.stopPropagation()
          setHovered(true)
          setHoveredNode(targetId)
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          setHovered(false)
          setHoveredNode(null)
          document.body.style.cursor = 'auto'
        }}
      >
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={isMarked ? 0.6 : 0.25}
          roughness={0.5}
          metalness={0.1}
          side={THREE.DoubleSide}
          transparent
          depthWrite={false}
          opacity={(isMarked ? 0.55 : 0.4) * fade}
        />
      </mesh>
      <lineSegments scale={scale} geometry={BOX_EDGES} raycast={() => null}>
        <lineBasicMaterial color={color} transparent opacity={fade} />
      </lineSegments>
      <Billboard position={[0, 0, size.depth / 2 + LABEL_LIFT]}>
        <LabelText
          fontSize={isMarked ? 0.2 : 0.15}
          maxWidth={size.width * 0.95}
          renderOrder={LABEL_ORDER}
          color={isMarked || hovered ? MARK_COLOR : '#f8fafc'}
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.03}
          outlineColor="#000000"
          fillOpacity={fade}
          outlineOpacity={fade}
        >
          {method.name}
        </LabelText>
      </Billboard>
    </group>
  )
}
