import { PLACEMENT_LIMITS } from '@diagram-builder/core'
import { describe, expect, it } from 'vitest'
import { PLACEMENT_VERSION, type Placement } from '../../layout/placementMemory'
import { findStoreProblem, MAX_BYTES, MAX_ROWS } from './placementLimits'

const city = (extra: Partial<Placement> = {}): Placement => ({
  version: PLACEMENT_VERSION,
  plots: [['a.ts', 0, 0, 8]],
  districts: [['.', 0, 2 * Math.PI, 0, 16]],
  libraries: [],
  ...extra,
})

describe('findStoreProblem', () => {
  it('accepts a city within the limits', () => {
    expect(findStoreProblem(city())).toBeNull()
  })

  it('names too many rows', () => {
    const plots = Array.from({ length: MAX_ROWS + 1 }, (_, i): Placement['plots'][number] => [
      `f${i}`,
      0,
      0,
      1,
    ])
    expect(findStoreProblem(city({ plots }))).toContain('rows')
  })

  it('names a distance above the limit', () => {
    const far = city({ plots: [['a.ts', PLACEMENT_LIMITS.distance + 1, 0, 8]] })
    expect(findStoreProblem(far)).toContain('plots.0.1')
  })

  it('names too many bytes', () => {
    const long = 'x'.repeat(MAX_BYTES)
    expect(findStoreProblem(city({ plots: [[long, 0, 0, 8]] }))).toContain('bytes')
  })
})
