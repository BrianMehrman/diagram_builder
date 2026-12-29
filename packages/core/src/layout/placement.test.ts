import { describe, expect, it } from 'vitest'
import { PLACEMENT_CASES } from './placementCases'
import { findPlacementProblem, isValidPlacement } from './placement'

describe('placement check', () => {
  it.each(PLACEMENT_CASES)('judges $name', ({ value, valid }) => {
    expect(isValidPlacement(value)).toBe(valid)
    expect(findPlacementProblem(value) === null).toBe(valid)
  })

  it('names the field of the first problem', () => {
    const problem = (name: string) =>
      findPlacementProblem(PLACEMENT_CASES.find((c) => c.name === name)?.value)
    expect(problem('version 1')?.path).toEqual(['version'])
    expect(problem('no center district')?.path).toEqual(['districts'])
    expect(problem('a missing coordinate')?.path).toEqual(['plots', 0])
    expect(problem('NaN')?.path).toEqual(['plots', 0, 1])
  })
})
