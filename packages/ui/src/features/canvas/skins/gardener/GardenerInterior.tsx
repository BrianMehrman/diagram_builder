/**
 * GardenerInterior
 *
 * Inside a tree: each method's cluster of leaves shows in the color of its kind, with the
 * method's name, and picks the method when clicked (the structure, for the method of an
 * interface, which has no node). The branches and leaves of the tree itself
 * (drawn by `Plants`) fade to let the clusters show. A cluster sits where the tree grew the
 * leaves of the same method (see `plantGrowth`), so the same leaves carry the name.
 */

import { useMemo, useState } from 'react'
import { Billboard } from '@react-three/drei'
import * as THREE from 'three'
import { LabelText } from '../../components/labels/LabelText'
import { MoreLabel } from '../../components/labels/MoreLabel'
import type { InsideMethod } from '../../interior/insideMethods'
import { MARK_COLOR, methodColor, useIsMarked } from '../../interior/methodLook'
import { useCanvasStore } from '../../store'
import { methodClumps, plantMethodCount } from './plantGrowth'
import type { SkinInteriorProps } from '../types'
import type { Clump } from './treeGeometry'

const CLUSTER = new THREE.IcosahedronGeometry(1, 1)
const CLUSTER_OPACITY = 0.5
/** The marker of a cluster is a smaller ball inside the leaves, so that it fits the view */
const MARKER_SIZE = 0.6
/** Names are drawn after everything translucent, so that nothing lies over them */
const LABEL_ORDER = 5

interface ClusterProps {
  method: InsideMethod
  /** What a click, a double-click and the pointer mean: the method's node, else the structure */
  targetId: string
  clump: Clump
  fade: number
}

function Cluster({ method, targetId, clump, fade }: ClusterProps) {
  const [hovered, setHovered] = useState(false)
  const selectNode = useCanvasStore((s) => s.selectNode)
  const setHoveredNode = useCanvasStore((s) => s.setHoveredNode)
  const requestFlyToNode = useCanvasStore((s) => s.requestFlyToNode)
  const isMarked = useIsMarked(method.node?.id)
  const color = hovered || isMarked ? MARK_COLOR : methodColor(method)
  const radius = Math.max(...clump.scale) * MARKER_SIZE

  return (
    <group position={clump.center}>
      <mesh
        geometry={CLUSTER}
        scale={clump.scale.map((size) => size * MARKER_SIZE) as [number, number, number]}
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
          emissiveIntensity={isMarked ? 0.6 : 0.3}
          flatShading
          side={THREE.DoubleSide}
          transparent
          depthWrite={false}
          opacity={(isMarked ? 0.6 : CLUSTER_OPACITY) * fade}
        />
      </mesh>
      {/* In front of the cluster, so that a branch through its middle does not hide the name */}
      <Billboard position={[0, 0, radius * 0.9]}>
        <LabelText
          fontSize={isMarked ? 0.22 : 0.16}
          maxWidth={radius * 1.8}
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

export function GardenerInterior({
  node,
  graph,
  envelope,
  methods,
  hiddenCount,
  crossFade,
}: SkinInteriorProps) {
  const { min, max } = envelope
  const width = max.x - min.x
  const height = max.y - min.y
  const { rootPath } = graph.metadata
  // The clusters are those of the tree: as many as the tree grew, one for each method
  const clumps = useMemo(
    () =>
      methodClumps(
        node,
        { width, height },
        plantMethodCount(node, { length: methods.length + hiddenCount }),
        rootPath
      ),
    [node, width, height, methods.length, hiddenCount, rootPath]
  )
  const top = clumps[methods.length - 1]

  return (
    <group name="gardener-interior" position={[(min.x + max.x) / 2, min.y, (min.z + max.z) / 2]}>
      {methods.map((method, i) => {
        const clump = clumps[i]
        // More methods than clumps: the extra ones have no leaves to carry them
        return clump ? (
          <Cluster
            key={method.key}
            method={method}
            targetId={method.node?.id ?? node.id}
            clump={clump}
            fade={crossFade}
          />
        ) : null
      })}
      {top && (
        <MoreLabel
          count={hiddenCount}
          what="methods"
          position={[0, top.center[1] + top.scale[1], 0]}
          fontSize={0.25}
          opacity={crossFade}
        />
      )}
    </group>
  )
}
