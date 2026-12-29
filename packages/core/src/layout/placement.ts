/**
 * What a stored city placement may contain. The UI makes placements and the API stores them for
 * everyone in the workspace, so both check them against the same limits.
 */

/** Raise it when the layout rules change so much that old cities should be planned again */
export const PLACEMENT_VERSION = 2

export const PLACEMENT_LIMITS = {
  /** From the middle of the city, in each direction, and for the size of a plot */
  distance: 20_000,
  /** Radians. A little more than a circle, for rounding. */
  angle: 6.3,
} as const

/** The folder of the files at the top; every city has it as its center */
const CENTER_DISTRICT = '.'

/** Where a stored placement is wrong, as a path into it, and why */
export interface PlacementProblem {
  path: Array<string | number>
  message: string
}

type Range = readonly [min: number, max: number, exclusiveMin?: boolean]
const { distance, angle } = PLACEMENT_LIMITS
const COORDINATE: Range = [-distance, distance]
const LENGTH: Range = [0, distance]
const SIZE: Range = [0, distance, true]
const ARC: Range = [0, angle]

const isIn = (value: unknown, [min, max, exclusive]: Range): boolean =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  (exclusive ? value > min : value >= min) &&
  value <= max

/** The first problem in a list of [name, number, ...] rows, or null */
function problemInRows(
  field: string,
  rows: unknown,
  columns: Array<readonly [string, Range]>
): PlacementProblem | null {
  if (!Array.isArray(rows)) return { path: [field], message: 'Expected a list' }
  for (const [index, row] of rows.entries()) {
    if (!Array.isArray(row) || row.length !== columns.length + 1) {
      return { path: [field, index], message: `Expected a row of ${columns.length + 1} values` }
    }
    if (typeof row[0] !== 'string') {
      return { path: [field, index, 0], message: 'Expected a name' }
    }
    for (const [i, [label, range]] of columns.entries()) {
      if (!isIn(row[i + 1], range)) {
        return {
          path: [field, index, i + 1],
          message: `${label} must be a finite number from ${range[2] ? 'above ' : ''}${range[0]} to ${range[1]}`,
        }
      }
    }
  }
  return null
}

/**
 * Null when this is a placement of the current version that the app can use, else the first
 * problem. The API and the UI both decide with it, so that the server stores nothing the app
 * would throw away.
 */
export function findPlacementProblem(value: unknown): PlacementProblem | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { path: [], message: 'Expected a placement' }
  }
  const { version, plots, districts, libraries } = value as Record<string, unknown>
  if (version !== PLACEMENT_VERSION) {
    return { path: ['version'], message: `Version must be ${PLACEMENT_VERSION}` }
  }
  const problem =
    problemInRows('plots', plots, [
      ['x', COORDINATE],
      ['z', COORDINATE],
      ['size', SIZE],
    ]) ??
    problemInRows('districts', districts, [
      ['arcStart', ARC],
      ['arcEnd', ARC],
      ['innerRadius', LENGTH],
      ['outerRadius', LENGTH],
    ]) ??
    problemInRows('libraries', libraries, [
      ['x', COORDINATE],
      ['z', COORDINATE],
    ])
  if (problem) return problem
  // Without the center there is no city to continue
  const hasCenter = (districts as unknown[][]).some((row) => row[0] === CENTER_DISTRICT)
  return hasCenter
    ? null
    : { path: ['districts'], message: `Missing the center district "${CENTER_DISTRICT}"` }
}

export const isValidPlacement = (value: unknown): boolean => findPlacementProblem(value) === null
