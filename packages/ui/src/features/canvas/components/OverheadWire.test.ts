/**
 * OverheadWire Utility Tests (Story 11-11, 11-13)
 *
 * Tests cover the pure arc-height, visibility, color, and material-type
 * utilities used by the component.
 * R3F rendering is not tested here (no jsdom dependency).
 */

import { describe, it, expect } from 'vitest'
import { getWireMaterialType } from '../views/cityViewUtils'

// ── getWireMaterialType (Story 11-13) ─────────────────────────────────────────

describe('getWireMaterialType', () => {
  it('returns "solid" for "calls" edges', () => {
    expect(getWireMaterialType('calls')).toBe('solid')
  })

  it('returns "dashed" for "composes" edges', () => {
    expect(getWireMaterialType('composes')).toBe('dashed')
  })

  it('returns "solid" for unknown edge types', () => {
    expect(getWireMaterialType('unknown')).toBe('solid')
    expect(getWireMaterialType('')).toBe('solid')
  })

  it('returns "solid" for "imports" (underground, not overhead)', () => {
    expect(getWireMaterialType('imports')).toBe('solid')
  })

  it('is case-insensitive for edge type lookup', () => {
    expect(getWireMaterialType('Composes')).toBe('dashed')
    expect(getWireMaterialType('COMPOSES')).toBe('dashed')
  })
})
