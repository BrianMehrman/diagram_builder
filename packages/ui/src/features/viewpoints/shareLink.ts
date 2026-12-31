/**
 * Viewpoint share links
 *
 * A link carries a viewpoint in its `viewpoint` query parameter: the viewpoint as JSON,
 * as UTF-8 bytes, in URL-safe base64. Everything in a link comes from outside the app, so
 * `decodeViewpointParam` checks the shape, the numbers and the size before anything is used.
 *
 * Links copied before 12.5-17 hold `btoa(JSON.stringify(viewpoint))` and still open: standard
 * base64 is accepted too, including a "+" that the query string turned into a space.
 */

import type { EdgeFilter } from '../canvas/edgeFilter'
import { readEdgeFilter } from '../canvas/edgeFilterParams'
import type { Viewpoint } from '../../shared/types'

/** The parts of a viewpoint a link applies */
export interface SharedViewpoint {
  name: string
  description?: string
  cameraPosition: { x: number; y: number; z: number }
  cameraTarget: { x: number; y: number; z: number }
  filters?: {
    lodLevel?: number
    nodeTypes?: string[]
    edgeTypes?: string[]
    edges?: EdgeFilter
  }
}

export type DecodedViewpoint =
  | { ok: true; viewpoint: SharedViewpoint }
  | { ok: false; error: string }

/** Longest value read from a link, in characters, before any decoding */
export const MAX_VIEWPOINT_PARAM_LENGTH = 16_384
const MAX_NAME_LENGTH = 200
const MAX_DESCRIPTION_LENGTH = 1_000
const MAX_FILTER_ITEMS = 50
const MAX_FILTER_ITEM_LENGTH = 100
/** Coordinates beyond this are far outside any city and would break the camera */
const MAX_COORDINATE = 1_000_000
const MIN_LOD = 1
const MAX_LOD = 5

export function encodeViewpointParam(viewpoint: Viewpoint): string {
  const shared: SharedViewpoint = {
    name: viewpoint.name,
    ...(viewpoint.description && { description: viewpoint.description }),
    cameraPosition: viewpoint.cameraPosition,
    cameraTarget: viewpoint.cameraTarget,
    ...(viewpoint.filters && { filters: viewpoint.filters }),
  }
  const bytes = new TextEncoder().encode(JSON.stringify(shared))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function buildViewpointUrl(viewpoint: Viewpoint, location: Location): string {
  return `${location.origin}${location.pathname}?viewpoint=${encodeViewpointParam(viewpoint)}`
}

const invalid = (error: string): DecodedViewpoint => ({ ok: false, error })

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function readText(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.length <= max ? value : null
}

function readPoint(value: unknown): { x: number; y: number; z: number } | null {
  if (!isRecord(value)) return null
  const { x, y, z } = value
  for (const n of [x, y, z]) {
    if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > MAX_COORDINATE) return null
  }
  return { x: x as number, y: y as number, z: z as number }
}

function readList(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > MAX_FILTER_ITEMS) return null
  const items: string[] = []
  for (const item of value) {
    const text = readText(item, MAX_FILTER_ITEM_LENGTH)
    if (text === null) return null
    items.push(text)
  }
  return items
}

type Filters = NonNullable<SharedViewpoint['filters']>

function readFilters(value: unknown): Filters | null {
  if (!isRecord(value)) return null
  const filters: Filters = {}
  if ('lodLevel' in value) {
    const lod = value.lodLevel
    if (typeof lod !== 'number' || !Number.isInteger(lod) || lod < MIN_LOD || lod > MAX_LOD) {
      return null
    }
    filters.lodLevel = lod
  }
  if ('edges' in value) {
    const edges = readEdgeFilter(value.edges)
    if (edges === null) return null
    filters.edges = edges
  }
  for (const key of ['nodeTypes', 'edgeTypes'] as const) {
    if (key in value) {
      const list = readList(value[key])
      if (list === null) return null
      filters[key] = list
    }
  }
  return filters
}

function decodeBase64Text(param: string): string | null {
  // "+" read from a query string arrives as a space; the URL-safe form uses "-" and "_"
  const base64 = param.replace(/ /g, '+').replace(/-/g, '+').replace(/_/g, '/')
  try {
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/**
 * Check the value of a `viewpoint` query parameter and return the parts of it the app uses.
 * Fields it does not use are dropped, not passed on.
 */
export function decodeViewpointParam(param: string): DecodedViewpoint {
  if (param.length === 0) return invalid('The link is empty.')
  if (param.length > MAX_VIEWPOINT_PARAM_LENGTH) return invalid('The link is too long.')

  const text = decodeBase64Text(param)
  if (text === null) return invalid('The link is not valid.')

  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return invalid('The link is not valid.')
  }
  if (!isRecord(data)) return invalid('The link does not hold a viewpoint.')

  const name = readText(data.name, MAX_NAME_LENGTH)
  if (!name) return invalid('The viewpoint has no valid name.')

  const cameraPosition = readPoint(data.cameraPosition)
  const cameraTarget = readPoint(data.cameraTarget)
  if (!cameraPosition || !cameraTarget) return invalid('The camera position is not valid.')

  const viewpoint: SharedViewpoint = { name, cameraPosition, cameraTarget }

  if (data.description !== undefined) {
    const description = readText(data.description, MAX_DESCRIPTION_LENGTH)
    if (description === null) return invalid('The description is not valid.')
    if (description) viewpoint.description = description
  }

  if (data.filters !== undefined) {
    const filters = readFilters(data.filters)
    if (filters === null) return invalid('The filters are not valid.')
    viewpoint.filters = filters
  }

  return { ok: true, viewpoint }
}
