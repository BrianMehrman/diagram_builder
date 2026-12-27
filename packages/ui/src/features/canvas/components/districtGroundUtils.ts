/**
 * District Ground Utilities
 *
 * Pure utility functions for deterministic district color assignment.
 */

/**
 * Color palette for district ground planes.
 * Muted, desaturated colors that work well as ground overlays.
 */
export const districtColorPalette: string[] = [
  '#2d4a3e', // dark teal
  '#4a3d2d', // dark amber
  '#2d3a4a', // dark slate blue
  '#4a2d3d', // dark mauve
  '#3d4a2d', // dark olive
  '#2d4a4a', // dark cyan
  '#4a3d4a', // dark purple
  '#4a4a2d', // dark gold
  '#2d2d4a', // dark indigo
  '#3d2d4a', // dark violet
  '#4a2d2d', // dark rust
  '#2d4a2d', // dark forest
]

/**
 * Simple string hash for deterministic color selection.
 */
function hashString(str: string): number {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = (hash << 5) - hash + char
    hash = hash & hash // Convert to 32-bit integer
  }
  return Math.abs(hash)
}

/**
 * The color of a folder. It depends on the name only, so a folder keeps its color when others are
 * added or removed. Two folders can have the same color.
 *
 * @param districtName - Folder, relative to the repository
 * @returns A hex color string from the palette
 */
export function getDistrictColor(districtName: string): string {
  return pickColor(districtName, districtColorPalette)
}

/** Always the same color of the palette for the same name */
export function pickColor(name: string, palette: readonly string[]): string {
  return palette[hashString(name) % palette.length] ?? '#2d4a3e'
}
