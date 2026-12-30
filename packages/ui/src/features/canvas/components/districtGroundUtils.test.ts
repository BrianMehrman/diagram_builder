import { describe, it, expect } from 'vitest'
import { getDistrictColor, districtColorPalette } from './districtGroundUtils'

describe('districtGroundUtils', () => {
  describe('getDistrictColor', () => {
    it('should return the same color for the same district name', () => {
      const color1 = getDistrictColor('src/features')
      const color2 = getDistrictColor('src/features')
      expect(color1).toBe(color2)
    })

    it('should return a valid hex color or hsl string', () => {
      const color = getDistrictColor('src/components')
      expect(color).toMatch(/^(#[0-9a-f]{6}|hsl\(\d+,\s*\d+%,\s*\d+%\))$/i)
    })
  })

  describe('districtColorPalette', () => {
    it('should have at least 8 colors', () => {
      expect(districtColorPalette.length).toBeGreaterThanOrEqual(8)
    })

    it('should contain unique colors', () => {
      const unique = new Set(districtColorPalette)
      expect(unique.size).toBe(districtColorPalette.length)
    })
  })
})
