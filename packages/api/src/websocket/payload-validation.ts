/**
 * Checks of what sockets send. Nothing here asks the database; it only bounds sizes and
 * rejects values that would poison what is relayed to the other members of a session.
 */

const MAX_ID_LENGTH = 128
const MAX_NAME_LENGTH = 200
const MAX_COLOR_LENGTH = 32
/** Far beyond any scene, and small enough to stay a plain number */
const MAX_COORDINATE = 1e7

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_ID_LENGTH
}

function isVector(value: unknown): value is { x: number; y: number; z: number } {
  if (!isRecord(value)) return false
  return [value.x, value.y, value.z].every(
    (n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= MAX_COORDINATE
  )
}

export interface JoinPayload {
  workspaceId: string
  repositoryId?: string
}

export function parseJoin(data: unknown): JoinPayload | null {
  if (!isRecord(data) || !isId(data.workspaceId)) return null
  if (data.repositoryId === undefined || data.repositoryId === null) {
    return { workspaceId: data.workspaceId }
  }
  return isId(data.repositoryId)
    ? { workspaceId: data.workspaceId, repositoryId: data.repositoryId }
    : null
}

export interface PositionPayload {
  position: { x: number; y: number; z: number }
  target: { x: number; y: number; z: number }
  color?: string
}

export function parsePosition(data: unknown): PositionPayload | null {
  if (!isRecord(data) || !isVector(data.position) || !isVector(data.target)) return null
  if (data.color === undefined) return { position: data.position, target: data.target }
  if (typeof data.color !== 'string' || data.color.length > MAX_COLOR_LENGTH) return null
  return { position: data.position, target: data.target, color: data.color }
}

export function parseViewpointId(data: unknown): { viewpointId: string } | null {
  return isRecord(data) && isId(data.viewpointId) ? { viewpointId: data.viewpointId } : null
}

export function parseViewpointCreated(data: unknown): { viewpointId: string; name: string } | null {
  const base = parseViewpointId(data)
  if (!base || !isRecord(data)) return null
  const name = data.name
  if (typeof name !== 'string' || name.length > MAX_NAME_LENGTH) return null
  return { ...base, name }
}
