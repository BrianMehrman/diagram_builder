/**
 * Good and bad placements for the tests of everything that checks one: the core check, the API
 * schema and the UI parser must all give the same verdict on each of these.
 */

import { PLACEMENT_LIMITS, PLACEMENT_VERSION } from './placement.js'

export interface PlacementCase {
  name: string
  value: unknown
  valid: boolean
}

const good = {
  version: PLACEMENT_VERSION,
  plots: [['src/a.ts', 1.5, -2, 4]],
  districts: [
    ['.', 0, 6.28, 0, 16],
    ['src', 0, 3, 20, 40],
  ],
  libraries: [['external:react', 30, -4.5]],
}
const { distance, angle } = PLACEMENT_LIMITS

export const PLACEMENT_CASES: PlacementCase[] = [
  { name: 'a placement of the current version', value: good, valid: true },
  {
    name: 'an empty city with a center',
    value: { ...good, plots: [], libraries: [] },
    valid: true,
  },
  {
    name: 'values on the limits',
    value: { ...good, plots: [['a', distance, -distance, distance]] },
    valid: true,
  },
  { name: 'nothing', value: undefined, valid: false },
  { name: 'null', value: null, valid: false },
  { name: 'a text', value: 'x', valid: false },
  { name: 'a list', value: [], valid: false },
  { name: 'an empty object', value: {}, valid: false },
  { name: 'version 1', value: { ...good, version: 1 }, valid: false },
  { name: 'version 0', value: { ...good, version: 0 }, valid: false },
  { name: 'a later version', value: { ...good, version: PLACEMENT_VERSION + 1 }, valid: false },
  {
    name: 'a version as text',
    value: { ...good, version: String(PLACEMENT_VERSION) },
    valid: false,
  },
  {
    name: 'no center district',
    value: { ...good, districts: [['src', 0, 3, 20, 40]] },
    valid: false,
  },
  { name: 'no districts', value: { ...good, districts: [] }, valid: false },
  { name: 'plots that are not a list', value: { ...good, plots: null }, valid: false },
  { name: 'a missing coordinate', value: { ...good, plots: [['a', 1, 2]] }, valid: false },
  { name: 'a text as coordinate', value: { ...good, plots: [['a', '1', 2, 4]] }, valid: false },
  { name: 'NaN', value: { ...good, plots: [['a', NaN, 0, 4]] }, valid: false },
  { name: 'Infinity', value: { ...good, plots: [['a', 0, Infinity, 4]] }, valid: false },
  { name: '-Infinity', value: { ...good, libraries: [['a', -Infinity, 0]] }, valid: false },
  {
    name: 'a plot too far away',
    value: { ...good, plots: [['a', distance + 1, 0, 4]] },
    valid: false,
  },
  { name: 'a plot without a size', value: { ...good, plots: [['a', 0, 0, 0]] }, valid: false },
  { name: 'a negative size', value: { ...good, plots: [['a', 0, 0, -4]] }, valid: false },
  {
    name: 'a ground that is too large',
    value: { ...good, districts: [['.', 0, 6, 0, distance + 1]] },
    valid: false,
  },
  { name: 'a ground as text', value: { ...good, districts: [['.', 0, 6, 0, '16']] }, valid: false },
  {
    name: 'an arc of more than a circle',
    value: { ...good, districts: [['.', 0, angle + 0.1, 0, 16]] },
    valid: false,
  },
  { name: 'a library too far away', value: { ...good, libraries: [['a', 0, -1e9]] }, valid: false },
  { name: 'a name that is not text', value: { ...good, plots: [[1, 0, 0, 4]] }, valid: false },
  { name: 'no libraries', value: { ...good, libraries: undefined }, valid: false },
]
