/**
 * GardenerOverhead
 *
 * Calls as vines from plant to plant. The city decides which edges are visible; here they only
 * look different. The vines of one type and one highlight state are drawn together.
 */

import { useMemo } from 'react'
import { Line } from '@react-three/drei'
import * as THREE from 'three'
import { InstancedBatch, type BatchInstance } from '../../components/InstancedBatch'
import { isSkyEdgeVisible } from '../../components/skyEdgeUtils'
import { EdgeTypeLabel } from '../../layouts/city/EdgeTypeLabel'
import { getNodeRooftopY, useOverheadEdges } from '../../layouts/city/useOverheadEdges'
import { useCanvasStore } from '../../store'
import { useFocusNodeId } from '../../hooks/useFocusNodeId'
import {
  getWireMaterialType,
  isWireVisible,
  resolveWireLook,
  type WireHighlight,
} from '../../views/wireUtils'
import type { IVMEdge, IVMNode, Position3D } from '../../../../shared/types'
import type { SkinLayerProps } from '../types'
import { edgeRandom, growVine, type Vine, type VinePart } from './edgeCurves'
import { STANDING_STONE, VINE_COLORS } from './plantKinds'

const COLORS: Partial<Record<string, string>> = VINE_COLORS
const DEFAULT_COLOR = '#d9d08a'
/** In pixels of the screen */
const VINE_WIDTH = 1.8
const PATH_Y = 0.01

/** Both are 1 in size; the leaf points up */
const LEAF = new THREE.ConeGeometry(1, 1, 5)
const KNOT = new THREE.IcosahedronGeometry(1, 0)
const UP = new THREE.Vector3(0, 1, 0)

/** A vine of a file grows out of its bed */
function getPlantTop(node: IVMNode | undefined): number {
  if (node?.type === 'file') return 0
  if (node?.metadata.properties?.isExternal === true) return STANDING_STONE.height
  return getNodeRooftopY(node)
}

interface PlacedEdge {
  edge: IVMEdge
  /** The tops of the plants at both ends */
  from: Position3D
  to: Position3D
}

export function GardenerOverhead({ graph }: SkinLayerProps) {
  const { edges, positions, nodeMap, highlightOf } = useOverheadEdges(graph)
  const lodLevel = useCanvasStore((s) => s.lodLevel)
  const focusNodeId = useFocusNodeId()
  const { rootPath } = graph.metadata

  const placed = useMemo(
    () =>
      edges.flatMap((edge): PlacedEdge[] => {
        const [source, target] = [positions.get(edge.source), positions.get(edge.target)]
        if (!source || !target) return []
        return [
          {
            edge,
            from: { ...source, y: getPlantTop(nodeMap.get(edge.source)) },
            to: { ...target, y: getPlantTop(nodeMap.get(edge.target)) },
          },
        ]
      }),
    [edges, positions, nodeMap]
  )
  // Grown on the placed edges only: a new selection must not grow them again
  const grown = useMemo(
    () =>
      placed.map(({ edge, from, to }) => {
        const { type, source, target } = edge
        const isKnotted = getWireMaterialType(type) === 'dashed'
        return {
          edge,
          vine: growVine(from, to, isKnotted, edgeRandom(type, source, target, rootPath)),
        }
      }),
    [placed, rootPath]
  )
  const vineGroups = useMemo(() => {
    const groups = new Map<string, { type: string; state: WireHighlight; vines: Vine[] }>()
    for (const { edge, vine } of grown) {
      const state = highlightOf(edge)
      const key = `${edge.type}|${state}`
      const group = groups.get(key)
      if (group) group.vines.push(vine)
      else groups.set(key, { type: edge.type, state, vines: [vine] })
    }
    return [...groups]
  }, [grown, highlightOf])

  if (!isWireVisible(lodLevel)) return null
  return (
    <group name="vines">
      {vineGroups.map(([key, { type, state, vines }]) => (
        <VinesOfType
          key={key}
          vines={vines}
          state={state}
          color={COLORS[type] ?? DEFAULT_COLOR}
          edgeType={type}
        />
      ))}
      <Paths placed={placed} />
      {placed.map(({ edge, from, to }) =>
        edge.source === focusNodeId || edge.target === focusNodeId ? (
          <EdgeTypeLabel
            key={edge.id}
            type={edge.type}
            position={[(from.x + to.x) / 2, Math.max(from.y, to.y) + 2, (from.z + to.z) / 2]}
          />
        ) : null
      )}
    </group>
  )
}

function toLeaf({ position, direction }: VinePart, size: number, color: string): BatchInstance {
  const turn = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...direction))
  return {
    id: '',
    position,
    scale: [size * 0.35, size, size * 0.35],
    color,
    rotation: [turn.x, turn.y, turn.z, turn.w],
  }
}

interface VinesOfTypeProps {
  vines: Vine[]
  state: WireHighlight
  /** The colour of the type; a highlight has its own */
  color: string
  edgeType: string
}

/** The state of a group never changes (it is part of the key), so the material flags are fixed */
function VinesOfType({ vines, state, color: baseColor, edgeType }: VinesOfTypeProps) {
  const { color, opacity } = resolveWireLook(edgeType, state, baseColor, 1)
  const isDimmed = state === 'dimmed'
  const pieces = useMemo(() => vines.flatMap((vine) => vine.pieces), [vines])
  const leaves = useMemo(
    () =>
      vines.flatMap(({ leaves, bud }) => [
        ...leaves.map((leaf) => toLeaf(leaf, 0.5, color)),
        toLeaf(bud, 0.9, color),
      ]),
    [vines, color]
  )
  const knots = useMemo(
    () =>
      vines.flatMap((vine) =>
        vine.knots.map(
          (position): BatchInstance => ({ id: '', position, scale: [0.2, 0.2, 0.2], color })
        )
      ),
    [vines, color]
  )
  return (
    <>
      <Line
        segments
        points={pieces}
        color={color}
        lineWidth={VINE_WIDTH}
        transparent={isDimmed}
        opacity={opacity}
        depthWrite={!isDimmed}
      />
      <InstancedBatch geometry={LEAF} instances={leaves}>
        <meshBasicMaterial transparent={isDimmed} opacity={opacity} depthWrite={!isDimmed} />
      </InstancedBatch>
      <InstancedBatch geometry={KNOT} instances={knots}>
        <meshBasicMaterial transparent={isDimmed} opacity={opacity} depthWrite={!isDimmed} />
      </InstancedBatch>
    </>
  )
}

/** Straight lines on the ground below the vines, which the transit map shows clearly */
function Paths({ placed }: { placed: PlacedEdge[] }) {
  const lodLevel = useCanvasStore((s) => s.lodLevel)
  const edgeTierVisibility = useCanvasStore((s) => s.citySettings.edgeTierVisibility)
  const transitMapMode = useCanvasStore((s) => s.citySettings.transitMapMode)

  const points = useMemo(
    () =>
      placed
        .filter(({ edge }) => isSkyEdgeVisible(edge.type, lodLevel, edgeTierVisibility))
        .flatMap(
          ({ from, to }): Array<[number, number, number]> => [
            [from.x, PATH_Y, from.z],
            [to.x, PATH_Y, to.z],
          ]
        ),
    [placed, lodLevel, edgeTierVisibility]
  )
  if (points.length === 0) return null
  return (
    <Line
      segments
      points={points}
      color={DEFAULT_COLOR}
      lineWidth={1}
      transparent
      opacity={transitMapMode ? 1 : 0.25}
      depthWrite={false}
    />
  )
}
