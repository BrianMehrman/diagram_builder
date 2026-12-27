import { QuadraticBezierCurve3, Vector3 } from 'three'

export const SHORT_PIPE_THRESHOLD = 15
export const SHORT_PIPE_DEPTH = 2
export const LONG_PIPE_DEPTH = 4

/** Bright, because the tinted ground is drawn over them. Blue and orange also differ for color-blind people. */
export const PIPE_COLORS: Record<string, string> = {
  imports: '#38bdf8',
  depends_on: '#38bdf8',
  extends: '#fb923c',
  inherits: '#fb923c',
  implements: '#d8b4fe',
}
export const PIPE_DEFAULT_COLOR = '#38bdf8'

/** In pixels of the screen, so that a pipe is as visible from far away as from nearby */
export const PIPE_WIDTH: Record<string, number> = {
  imports: 1.5,
  depends_on: 1.5,
  extends: 3.5,
  inherits: 3.5,
  implements: 2.5,
}
export const PIPE_DEFAULT_WIDTH = 1.5

export function getPipeDepth(
  source: { x: number; z: number },
  target: { x: number; z: number }
): number {
  const dx = target.x - source.x
  const dz = target.z - source.z
  return Math.sqrt(dx * dx + dz * dz) > SHORT_PIPE_THRESHOLD ? LONG_PIPE_DEPTH : SHORT_PIPE_DEPTH
}

export function calculatePipeRoute(
  source: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number },
  pipeDepth: number
): Array<{ x: number; y: number; z: number }> {
  const midX = (source.x + target.x) / 2
  const midZ = (source.z + target.z) / 2
  return [
    { x: source.x, y: 0, z: source.z },
    { x: source.x, y: -pipeDepth, z: source.z },
    { x: midX, y: -pipeDepth, z: midZ },
    { x: target.x, y: -pipeDepth, z: target.z },
    { x: target.x, y: 0, z: target.z },
  ]
}

const CORNER_RADIUS = 1
/** Straight pieces per corner: enough to look round */
const CORNER_PIECES = 4

/** The route of a pipe with rounded corners, as separate pieces: start, end, start, end, … */
export function getPipeSegments(
  source: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number }
): Array<[number, number, number]> {
  const route = calculatePipeRoute(source, target, getPipeDepth(source, target))
  const corners = route.map(({ x, y, z }) => new Vector3(x, y, z))
  const points = corners.flatMap((corner, i) => {
    const before = corners[i - 1]
    const after = corners[i + 1]
    if (!before || !after) return [corner]
    const isStraight = before.y === corner.y && corner.y === after.y
    if (isStraight) return []
    const towards = (other: Vector3) => {
      const reach = Math.min(CORNER_RADIUS, corner.distanceTo(other) / 2)
      return corner.clone().add(other.clone().sub(corner).setLength(reach))
    }
    return new QuadraticBezierCurve3(towards(before), corner, towards(after)).getPoints(
      CORNER_PIECES
    )
  })
  const flat = points.map(({ x, y, z }): [number, number, number] => [x, y, z])
  return flat.slice(1).flatMap((point, i) => [flat[i] ?? point, point])
}
