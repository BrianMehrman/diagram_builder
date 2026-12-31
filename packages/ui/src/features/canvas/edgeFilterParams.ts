/**
 * The edge filter in a link: as URL parameters, and as a part of a viewpoint.
 *
 * What is read here comes from outside the app, so every value is checked before it is used.
 */

import { DEFAULT_FILTER, isDefaultFilter, type EdgeDirection, type EdgeFilter } from './edgeFilter'

/** Longest path a link carries, in characters */
export const MAX_PATH_LENGTH = 200

/** Adds only what is not the default, so a link without a filter stays as it was */
export function writeFilterParams(params: URLSearchParams, filter: EdgeFilter): void {
  const { kinds, path, hideTests, direction, hideUncertain } = filter
  const hidden = [
    !kinds.calls && 'calls',
    !kinds.imports && 'imports',
    !kinds.inheritance && 'inheritance',
    hideTests && 'tests',
    hideUncertain && 'uncertain',
  ].filter(Boolean)
  if (hidden.length > 0) params.set('hide', hidden.join(','))
  if (direction !== 'both') params.set('dir', direction)
  if (path.trim()) params.set('touch', path)
}

/** Wrong values are ignored and the rest is used. Null when nothing differs from the default. */
export function readFilterParams(params: URLSearchParams): EdgeFilter | null {
  const hidden = params.get('hide')?.split(',') ?? []
  const direction = params.get('dir')
  const path = params.get('touch') ?? ''
  const filter: EdgeFilter = {
    kinds: {
      calls: !hidden.includes('calls'),
      imports: !hidden.includes('imports'),
      inheritance: !hidden.includes('inheritance'),
    },
    path: path.length <= MAX_PATH_LENGTH ? path : DEFAULT_FILTER.path,
    hideTests: hidden.includes('tests'),
    direction: isDirection(direction) ? direction : DEFAULT_FILTER.direction,
    hideUncertain: hidden.includes('uncertain'),
  }
  return isDefaultFilter(filter) ? null : filter
}

/** A whole filter, or null when any part of it is wrong. Unknown keys are dropped. */
export function readEdgeFilter(value: unknown): EdgeFilter | null {
  if (!isRecord(value) || !isRecord(value.kinds)) return null
  const { calls, imports, inheritance } = value.kinds
  const { path, hideTests, direction, hideUncertain } = value
  if (
    typeof calls !== 'boolean' ||
    typeof imports !== 'boolean' ||
    typeof inheritance !== 'boolean' ||
    typeof path !== 'string' ||
    path.length > MAX_PATH_LENGTH ||
    typeof hideTests !== 'boolean' ||
    !isDirection(direction) ||
    typeof hideUncertain !== 'boolean'
  ) {
    return null
  }
  return { kinds: { calls, imports, inheritance }, path, hideTests, direction, hideUncertain }
}

function isDirection(value: unknown): value is EdgeDirection {
  return value === 'both' || value === 'out' || value === 'in'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
