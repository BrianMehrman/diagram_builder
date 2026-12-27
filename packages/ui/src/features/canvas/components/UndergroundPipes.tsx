/**
 * UndergroundPipes Component
 *
 * Renders imports and inheritance as pipes below the ground (y < 0).
 *
 * Route: source at surface → drop to pipe depth → horizontal run → rise to surface, with an
 * arrowhead where it comes up. Color and width encode the relationship type. All pipes of one
 * type are one object: a repository has hundreds of them.
 *
 * The width is in pixels of the screen, so that pipes show at any distance. They are drawn
 * before everything transparent on the ground, which then tints them instead of hiding them.
 */

import { useMemo } from 'react'
import { Line } from '@react-three/drei'
import { ConeGeometry } from 'three'
import type { Position3D } from '../../../shared/types'
import {
  getPipeSegments,
  PIPE_COLORS,
  PIPE_DEFAULT_COLOR,
  PIPE_DEFAULT_WIDTH,
  PIPE_WIDTH,
} from '../views/pipeUtils'
import { InstancedBatch, type BatchInstance } from './InstancedBatch'

export interface Pipe {
  id: string
  /** Ids of the nodes at both ends */
  source: string
  target: string
  sourcePosition: Position3D
  targetPosition: Position3D
  /** Edge relationship type: drives color and width */
  edgeType: string
}

/** How a skin draws what is below the ground. The width is the same in all of them. */
export interface PipeLook {
  /** By edge type */
  colors: Record<string, string>
  defaultColor: string
  /** The way of one pipe, as separate pieces: start, end, start, end, … */
  route: (pipe: Pipe) => Array<[number, number, number]>
}

const CITY_LOOK: PipeLook = {
  colors: PIPE_COLORS,
  defaultColor: PIPE_DEFAULT_COLOR,
  route: ({ sourcePosition, targetPosition }) => getPipeSegments(sourcePosition, targetPosition),
}

const PIPE_OPACITY = 0.9
/** Before the ground (0), after the buildings: those are opaque and so are drawn first */
const BELOW_GROUND_ORDER = -1

/** Pipes always come up vertically, so every arrowhead points up */
const ARROWHEAD = new ConeGeometry(0.15, 0.5, 6)

export function UndergroundPipes({ pipes, look = CITY_LOOK }: { pipes: Pipe[]; look?: PipeLook }) {
  const byType = useMemo(() => {
    const groups = new Map<string, Pipe[]>()
    for (const pipe of pipes) {
      const group = groups.get(pipe.edgeType) ?? []
      group.push(pipe)
      groups.set(pipe.edgeType, group)
    }
    return [...groups]
  }, [pipes])

  return (
    <group name="city-underground">
      {byType.map(([edgeType, group]) => (
        <PipesOfType key={edgeType} edgeType={edgeType} pipes={group} look={look} />
      ))}
    </group>
  )
}

function PipesOfType({
  edgeType,
  pipes,
  look,
}: {
  edgeType: string
  pipes: Pipe[]
  look: PipeLook
}) {
  const color = look.colors[edgeType] ?? look.defaultColor

  const points = useMemo(() => pipes.flatMap(look.route), [pipes, look])
  const arrowheads = useMemo(
    () =>
      pipes.map(
        ({ id, targetPosition: { x, z } }): BatchInstance => ({
          id,
          position: [x, 0, z],
          scale: [1, 1, 1],
          color,
        })
      ),
    [pipes, color]
  )

  return (
    <>
      <Line
        segments
        points={points}
        color={color}
        lineWidth={PIPE_WIDTH[edgeType] ?? PIPE_DEFAULT_WIDTH}
        transparent
        opacity={PIPE_OPACITY}
        depthWrite={false}
        renderOrder={BELOW_GROUND_ORDER}
      />
      <InstancedBatch geometry={ARROWHEAD} instances={arrowheads}>
        <meshBasicMaterial />
      </InstancedBatch>
    </>
  )
}
