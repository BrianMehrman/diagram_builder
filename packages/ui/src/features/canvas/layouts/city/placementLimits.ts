/**
 * What of a city can be remembered
 *
 * The server keeps a city only within its limits, and tells the app nothing useful when a city is
 * above them. So the app checks first, and says so once when a city is too large to remember.
 */

import { findPlacementProblem } from '@diagram-builder/core'
import type { Placement } from '../../layout/placementMemory'

/** The server accepts 1 MB. A city of about 11,000 files is larger than this. */
export const MAX_BYTES = 900_000
/**
 * Rows per list that the API takes (`MAX_ROWS` in `packages/api/src/validation/placement-schema.ts`).
 * The UI cannot import the API, so the number is repeated here.
 */
export const MAX_ROWS = 20_000

/** Why this city is too large to remember, or null when it can be stored */
export function findStoreProblem(city: Placement): string | null {
  const rows = Math.max(city.plots.length, city.districts.length, city.libraries.length)
  if (rows > MAX_ROWS) return `${rows} rows, the limit is ${MAX_ROWS}`
  // The distance and angle limits are the ones the server uses, from the shared check
  const problem = findPlacementProblem(city)
  if (problem) return `${problem.path.join('.')}: ${problem.message}`
  const bytes = new TextEncoder().encode(JSON.stringify(city)).length
  return bytes > MAX_BYTES ? `${bytes} bytes, the limit is ${MAX_BYTES}` : null
}
