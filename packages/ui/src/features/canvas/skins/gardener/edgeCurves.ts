/**
 * How vines and roots wind
 *
 * They take the way of the city's wires and pipes, with bends to the side. The same edge always
 * has the same bends.
 */

import { CatmullRomCurve3, QuadraticBezierCurve3, Vector3 } from 'three'
import { relativeId } from '../../layout/engines/layoutKeys'
import { seededRandom } from '../../layout/seededRandom'
import { calculatePipeRoute, getPipeDepth } from '../../views/pipeUtils'
import { calculateWireArcPeak } from '../../views/wireUtils'
import type { Position3D } from '../../../../shared/types'

type Triple = [number, number, number]

/** Random numbers for an edge. The key has no import folder in it, unlike the id of the edge. */
export const edgeRandom = (
  type: string,
  source: string,
  target: string,
  rootPath: string | null | undefined
) => seededRandom([type, relativeId(source, rootPath), relativeId(target, rootPath)].join(' '))

/** Moves points to the left and right in turn. The first and the last stay where they are. */
function bend(points: Vector3[], width: number, random: () => number): Vector3[] {
  const [first, last] = [points[0], points.at(-1)]
  if (!first || !last) return points
  const side = new Vector3(first.z - last.z, 0, last.x - first.x).normalize()
  const start = random() < 0.5 ? 1 : -1
  return points.map((point, i) => {
    if (i === 0 || i === points.length - 1) return point
    const direction = i % 2 === 0 ? start : -start
    return point.clone().addScaledVector(side, direction * width * (0.4 + random() * 0.6))
  })
}

const toPieces = (points: Vector3[]): Triple[] =>
  points.slice(1).flatMap((point, i): Triple[] => [(points[i] ?? point).toArray(), point.toArray()])

const VINE_BENDS = 7
/** Longer vines have more pieces, so that their bends stay round */
const piecesFor = (distance: number) => Math.round(Math.min(96, Math.max(24, distance)))
/** Every this many pieces, a knotted vine has a knot instead of a piece */
const KNOT_EVERY = 4

export interface VinePart {
  position: Triple
  /** Where the vine is going here */
  direction: Triple
}

export interface Vine {
  /** Start, end, start, end, … */
  pieces: Triple[]
  leaves: VinePart[]
  /** At the target, pointing at it */
  bud: VinePart
  knots: Triple[]
}

/** A vine from the top of one plant to the top of another. `y` of both ends is that top. */
export function growVine(
  source: Position3D,
  target: Position3D,
  isKnotted: boolean,
  random: () => number
): Vine {
  const [from, to] = [source, target].map(({ x, y, z }) => new Vector3(x, y, z)) as [
    Vector3,
    Vector3,
  ]
  const distance = Math.hypot(to.x - from.x, to.z - from.z)
  const top = from.clone().add(to).divideScalar(2)
  top.y = calculateWireArcPeak(from.y, to.y, distance)
  const arc = new QuadraticBezierCurve3(from, top, to).getPoints(VINE_BENDS)
  const curve = new CatmullRomCurve3(bend(arc, Math.min(1.5, distance * 0.06), random))

  const pieces = toPieces(curve.getPoints(piecesFor(distance)))
  const knots: Triple[] = []
  const drawn = pieces.filter((point, i) => {
    const isKnot = isKnotted && Math.floor(i / 2) % KNOT_EVERY === KNOT_EVERY - 1
    if (isKnot && i % 2 === 0) knots.push(point)
    return !isKnot
  })
  const partAt = (t: number): VinePart => ({
    position: curve.getPoint(t).toArray(),
    direction: curve.getTangent(t).toArray(),
  })
  return {
    pieces: drawn,
    leaves: [0.2, 0.4, 0.6, 0.8].map((t) => partAt(t + (random() - 0.5) * 0.1)),
    bud: partAt(1),
    knots,
  }
}

const ROOT_BENDS = 6
/** Few: a view of the whole garden has hundreds of roots */
const ROOT_PIECES = 28

/** A root as deep as the city's pipe between the same places, as separate pieces */
export function growRoot(source: Position3D, target: Position3D, random: () => number): Triple[] {
  const depth = getPipeDepth(source, target)
  const [start, down, , up, end] = calculatePipeRoute(source, target, depth).map(
    ({ x, y, z }) => new Vector3(x, y, z)
  )
  if (!start || !down || !up || !end) return []
  const run = Array.from({ length: ROOT_BENDS + 1 }, (_, i) =>
    down.clone().lerp(up, i / ROOT_BENDS)
  )
  const length = down.distanceTo(up)
  const width = Math.min(1.5, length * 0.06)
  const curve = new CatmullRomCurve3([start, ...bend(run, width, random), end])
  // The curve swings a little past its points: keep it below the ground
  const points = curve.getPoints(ROOT_PIECES).map((point) => point.setY(Math.min(point.y, 0)))
  return toPieces(points)
}
