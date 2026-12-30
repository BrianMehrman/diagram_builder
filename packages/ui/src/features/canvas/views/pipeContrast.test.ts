/** The pipes are drawn under the ground, so they must stand out from every ground color */
import { expect, it } from 'vitest'
import { Color } from 'three'
import { districtColorPalette } from '../components/districtGroundUtils'
import { ROOT_COLORS } from '../skins/gardener/GardenerUnderground'
import { SOILS } from '../skins/gardener/plantKinds'
import { PIPE_COLORS } from './pipeUtils'

/** Relative luminance as WCAG 2 defines it; three.js keeps colors linear already */
const light = (hex: string) => {
  const { r, g, b } = new Color(hex)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y)
  return (high! + 0.05) / (low! + 0.05)
}

it.each([
  ['architect', PIPE_COLORS, districtColorPalette, 3],
  // Light and shade make the soil darker on screen; the browser test reads the real pixels
  ['gardener', ROOT_COLORS, SOILS, 2.4],
] as const)('%s: every kind of pipe stands out', (_skin, pipes, grounds, least) => {
  for (const pipe of Object.values(pipes))
    for (const ground of grounds)
      expect(contrast(pipe, ground), `${pipe} on ${ground}`).toBeGreaterThan(least)
})

it.each([
  ['architect', PIPE_COLORS],
  ['gardener', ROOT_COLORS],
] as const)(
  '%s: imports and inheritance are told apart',
  (_skin, { imports, extends: inherits }) => {
    const [a, b] = [new Color(imports), new Color(inherits)]
    // Inheritance is warm: far less blue for its red
    expect(a.b / a.r).toBeGreaterThan((b.b / b.r) * 3)
  }
)
