/**
 * FilePlots Component
 *
 * Draws the ground plot and outline of every file in the city with a few draw calls.
 * Labels come from NearbyLabels, except the count of what is not drawn of a very large file.
 */

import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { useCanvasStore } from '../store'
import { MoreLabel } from './labels/MoreLabel'
import { InstancedBatch, type BatchInstance } from './InstancedBatch'
import type { BlockLayout } from '../layout/types'

const PLANE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
const PLOT_Y = 0.01
const HIGHLIGHT_Y = 0.015
const OUTLINE_Y = 0.02
/** The count stands at the front edge, over the buildings, and can be read from far away */
const MORE_HEIGHT = 3
const MORE_SIZE = 4

export interface FilePlot {
  block: BlockLayout
  color: string
}

const toInstance = ({ block, color }: FilePlot, y: number): BatchInstance => ({
  id: block.fileId,
  position: [block.position.x, block.position.y + y, block.position.z],
  scale: [block.footprint.width, 1, block.footprint.depth],
  color,
})

function buildOutlines(plots: FilePlot[]): THREE.BufferGeometry {
  const positions: number[] = []
  const colors: number[] = []
  for (const { block, color } of plots) {
    const { x, y, z } = block.position
    const w = block.footprint.width / 2
    const d = block.footprint.depth / 2
    const corners = [
      [x - w, z - d],
      [x + w, z - d],
      [x + w, z + d],
      [x - w, z + d],
    ] as const
    const { r, g, b } = new THREE.Color(color)
    corners.forEach(([x1, z1], i) => {
      const [x2, z2] = corners[(i + 1) % 4] ?? corners[0]
      positions.push(x1, y + OUTLINE_Y, z1, x2, y + OUTLINE_Y, z2)
      colors.push(r, g, b, r, g, b)
    })
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    .setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
}

export function FilePlots({ plots }: { plots: FilePlot[] }) {
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const selectedNodeId = useCanvasStore((s) => s.selectedNodeId)
  const selectNode = useCanvasStore((s) => s.selectNode)
  const setHoveredNode = useCanvasStore((s) => s.setHoveredNode)

  const instances = useMemo(() => plots.map((plot) => toInstance(plot, PLOT_Y)), [plots])
  const outlines = useMemo(() => buildOutlines(plots), [plots])
  useEffect(() => () => outlines.dispose(), [outlines])

  const highlight = (id: string | null, color: string) => {
    const plot = id === null ? undefined : plots.find(({ block }) => block.fileId === id)
    return plot ? [toInstance({ ...plot, color }, HIGHLIGHT_Y)] : []
  }
  const material = (opacity: number) => (
    <meshBasicMaterial
      transparent
      opacity={opacity}
      side={THREE.DoubleSide}
      forceSinglePass
      depthWrite={false}
    />
  )

  return (
    <group name="file-plots">
      <InstancedBatch
        geometry={PLANE}
        instances={instances}
        onSelect={selectNode}
        onHover={(id) => {
          setHoveredId(id)
          setHoveredNode(id)
        }}
      >
        {material(0.25)}
      </InstancedBatch>
      {hoveredId !== selectedNodeId && (
        <InstancedBatch geometry={PLANE} instances={highlight(hoveredId, '#d4a017')}>
          {material(0.35)}
        </InstancedBatch>
      )}
      <InstancedBatch geometry={PLANE} instances={highlight(selectedNodeId, '#f59e0b')}>
        {material(0.5)}
      </InstancedBatch>
      <lineSegments geometry={outlines}>
        <lineBasicMaterial vertexColors transparent opacity={0.3} />
      </lineSegments>
      {plots.map(({ block: { fileId, position, footprint, hiddenCount = 0 } }) =>
        hiddenCount > 0 ? (
          <MoreLabel
            key={fileId}
            count={hiddenCount}
            what="more in this file"
            position={[position.x, position.y + MORE_HEIGHT, position.z + footprint.depth / 2]}
            fontSize={MORE_SIZE}
          />
        ) : null
      )}
    </group>
  )
}
