// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { getDeprecatedOverlayBox, OVERLAY_MARGIN } from './deprecatedOverlayBox'
import { getDrawnBuilding } from '../buildings/drawnBuilding'
import type { IVMNode } from '../../../../shared/types'

function node(type: IVMNode['type']): IVMNode {
  return {
    id: type,
    type,
    metadata: {
      label: 'a.ts',
      path: 'src/a.ts',
      properties: { isDeprecated: true, methodCount: 5 },
    },
    lod: 1,
    position: { x: 0, y: 0, z: 0 },
  }
}

/** Does box a enclose box b, on every side? */
function encloses(
  a: ReturnType<typeof getDeprecatedOverlayBox>,
  b: ReturnType<typeof getDrawnBuilding>
) {
  const within = (centerA: number, sizeA: number, centerB: number, sizeB: number) =>
    centerA - sizeA / 2 < centerB - sizeB / 2 && centerA + sizeA / 2 > centerB + sizeB / 2
  return (
    within(a.center.x, a.width, b.center.x, b.width) &&
    within(a.center.y, a.height, b.center.y, b.height) &&
    within(a.center.z, a.depth, b.center.z, b.depth)
  )
}

describe('deprecated overlay box', () => {
  const plot = { x: 12, y: 0.1, z: -7 }
  const cases: [string, IVMNode, Parameters<typeof getDrawnBuilding>[2]][] = [
    ['a class', node('class'), {}],
    ['a base class', node('class'), { isBaseClass: true }],
    [
      'a class with an encoded footprint',
      node('class'),
      { encodingOptions: { encoding: 'dependencies', incomingEdgeCount: 40 } },
    ],
    ['a function kiosk', node('function'), {}],
  ]

  it.each(cases)('encloses the drawn building of %s', (_name, n, options) => {
    const drawn = getDrawnBuilding(n, plot, options)
    expect(encloses(getDeprecatedOverlayBox(drawn), drawn)).toBe(true)
  })

  it('clears the walls by enough to win the depth test', () => {
    expect(OVERLAY_MARGIN).toBeGreaterThanOrEqual(0.05)
  })
})

describe('deprecated overlay material', () => {
  it('is one material for every overlay, so it makes one texture and frees it once', async () => {
    const { getDeprecatedMaterial, disposeDeprecatedMaterial } = await import('./DeprecatedOverlay')
    const first = getDeprecatedMaterial()
    expect(getDeprecatedMaterial()).toBe(first)
    disposeDeprecatedMaterial()
    expect(getDeprecatedMaterial()).not.toBe(first)
    disposeDeprecatedMaterial()
  })
})
