import { describe, expect, it } from 'vitest'
import { PLACEMENT_CASES } from '@diagram-builder/core'
import { placementSchema } from './placement-schema'

describe('placementSchema', () => {
  it.each(PLACEMENT_CASES)('gives the verdict of the shared check on $name', ({ value, valid }) => {
    expect(placementSchema.safeParse(value).success).toBe(valid)
  })

  it('names the field in the issue', () => {
    const result = placementSchema.safeParse({
      version: 2,
      plots: [['a', 0, 0, 4]],
      districts: [['src', 0, 3, 20, 40]],
      libraries: [],
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.path).toEqual(['districts'])
    expect(result.error?.issues[0]?.message).toContain('center')
  })

  it('refuses an unknown field and too long a name', () => {
    const base = PLACEMENT_CASES[0]?.value as Record<string, unknown>
    expect(placementSchema.safeParse({ ...base, workspaceId: 'x' }).success).toBe(false)
    expect(
      placementSchema.safeParse({ ...base, plots: [['a'.repeat(5000), 0, 0, 4]] }).success
    ).toBe(false)
  })
})
