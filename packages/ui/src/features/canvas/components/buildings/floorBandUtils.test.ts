/**
 * Floor Band Utilities Tests
 */

import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import {
  getLogScaledHeight,
  getFloorCount,
  VISIBILITY_COLORS,
  applyFloorBandColors,
} from './floorBandUtils'
import { FLOOR_HEIGHT } from '../../views/cityViewUtils'
import { VISIBILITY_HEX } from '../../visibilityPalette'

describe('getLogScaledHeight', () => {
  it('returns depth-based height when methodCount is 0', () => {
    const h = getLogScaledHeight(0, 2)
    // getBuildingHeight(2) = (2+1)*FLOOR_HEIGHT
    expect(h).toBe(3 * FLOOR_HEIGHT)
  })

  it('returns depth-based height when methodCount is undefined', () => {
    const h = getLogScaledHeight(undefined, 1)
    expect(h).toBe(2 * FLOOR_HEIGHT)
  })

  it('returns log-scaled height for 1 method', () => {
    const h = getLogScaledHeight(1, 0)
    // log2(2) = 1, max(1,1) = 1 => 1 * FLOOR_HEIGHT
    expect(h).toBeCloseTo(1 * FLOOR_HEIGHT)
  })

  it('returns log-scaled height for 5 methods', () => {
    const h = getLogScaledHeight(5, 0)
    expect(h).toBeCloseTo(Math.log2(6) * FLOOR_HEIGHT)
  })

  it('returns log-scaled height for 10 methods', () => {
    const h = getLogScaledHeight(10, 0)
    expect(h).toBeCloseTo(Math.log2(11) * FLOOR_HEIGHT)
  })

  it('returns log-scaled height for 30 methods', () => {
    const h = getLogScaledHeight(30, 0)
    expect(h).toBeCloseTo(Math.log2(31) * FLOOR_HEIGHT)
  })

  it('returns log-scaled height for 100 methods', () => {
    const h = getLogScaledHeight(100, 0)
    expect(h).toBeCloseTo(Math.log2(101) * FLOOR_HEIGHT)
  })

  it('grows sub-linearly compared to linear scaling', () => {
    const linear100 = 100 * FLOOR_HEIGHT
    const log100 = getLogScaledHeight(100, 0)
    expect(log100).toBeLessThan(linear100)
  })
})

describe('getFloorCount', () => {
  it('returns 1 for undefined methodCount', () => {
    expect(getFloorCount(undefined)).toBe(1)
  })

  it('returns 1 for 0 methods', () => {
    expect(getFloorCount(0)).toBe(1)
  })

  it('returns methodCount when positive', () => {
    expect(getFloorCount(5)).toBe(5)
    expect(getFloorCount(10)).toBe(10)
  })
})

/** What a room of the same visibility gets: three.js turns its hex from sRGB into linear */
const rgbOf = (hex: string): [number, number, number] => {
  const { r, g, b } = new THREE.Color(hex)
  return [r, g, b]
}

describe('VISIBILITY_COLORS', () => {
  it.each(['public', 'private', 'protected', 'static'] as const)(
    'has the palette colour of %s, as three.js reads it from the hex',
    (key) => {
      expect(VISIBILITY_COLORS[key]).toEqual(rgbOf(VISIBILITY_HEX[key]))
    }
  )

  it('has an entry for no other key', () => {
    expect(Object.keys(VISIBILITY_COLORS).sort()).toEqual([
      'private',
      'protected',
      'public',
      'static',
    ])
  })
})

/** The colour attribute is a Float32Array, so the doubles of a THREE.Color lose their last digits */
const expectedFloats = (hex: string): number[] => rgbOf(hex).map((v) => Math.fround(v))

interface Triangle {
  middleY: number
  colours: number[][]
}

/** The triangles of a geometry, with the y of their middle and the colour at each corner */
function triangles(geo: THREE.BufferGeometry): Triangle[] {
  const pos = geo.getAttribute('position')
  const col = geo.getAttribute('color')
  const index = geo.getIndex()
  const corner = (n: number) => (index ? index.getX(n) : n)
  const count = (index ? index.count : pos.count) / 3
  return Array.from({ length: count }, (_, t) => {
    const corners = [0, 1, 2].map((k) => corner(t * 3 + k))
    return {
      middleY: corners.reduce((sum, c) => sum + pos.getY(c), 0) / 3,
      colours: corners.map((c) => [col.getX(c), col.getY(c), col.getZ(c)]),
    }
  })
}

const CYCLE = ['public', 'protected', 'private'] as const
const cycleOf = (n: number) => Array.from({ length: n }, (_, i) => CYCLE[i % CYCLE.length])
const SHAPES: Record<string, (h: number, floors: number) => THREE.BufferGeometry> = {
  box: (h, f) => new THREE.BoxGeometry(2, h, 2, 1, f, 1),
  cylinder: (h, f) => new THREE.CylinderGeometry(1, 1, h, 8, f),
  cone: (h, f) => new THREE.ConeGeometry(1, h, 32, f),
}

describe('applyFloorBandColors: one flat colour on each floor (AC-11)', () => {
  describe.each(Object.keys(SHAPES))('%s', (shape) => {
    it.each([1, 2, 3, 100])(
      'colours each triangle with the floor of its middle, %i floors',
      (n) => {
        const height = Math.max(n, 3) * 0.8
        const visibilities = cycleOf(n)
        const geo = applyFloorBandColors(SHAPES[shape]!(height, n), n, visibilities, height)
        const floorsSeen = new Set<number>()
        for (const { middleY, colours } of triangles(geo)) {
          // three equal colours: no fade inside a triangle
          expect(colours[1]).toEqual(colours[0])
          expect(colours[2]).toEqual(colours[0])
          const floor = Math.min(
            Math.max(Math.floor(((middleY + height / 2) / height) * n), 0),
            n - 1
          )
          floorsSeen.add(floor)
          expect(colours[0]).toEqual(expectedFloats(VISIBILITY_HEX[visibilities[floor]!]))
        }
        // every floor has walls, so the number of floors per colour matches the methods
        expect(floorsSeen.size).toBe(n)
      }
    )
  })

  it('gives the lowest floor to the bottom face and the top floor to the top face', () => {
    const geo = applyFloorBandColors(SHAPES.box!(6, 3), 3, ['private', 'public', 'protected'], 6)
    const all = triangles(geo)
    const bottom = all.filter((t) => t.middleY === -3)
    const top = all.filter((t) => t.middleY === 3)
    expect(bottom.length).toBeGreaterThan(0)
    expect(top.length).toBeGreaterThan(0)
    for (const t of bottom) expect(t.colours[0]).toEqual(expectedFloats(VISIBILITY_HEX.private))
    for (const t of top) expect(t.colours[0]).toEqual(expectedFloats(VISIBILITY_HEX.protected))
  })

  it('has no shared vertices: the geometry handed back is not indexed', () => {
    const geo = applyFloorBandColors(SHAPES.box!(6, 3), 3, cycleOf(3), 6)
    expect(geo.getIndex()).toBeNull()
  })

  it.each(['cylinder', 'cone'])('keeps the smooth normals of the %s', (shape) => {
    const before = SHAPES[shape]!(6, 3)
    const index = before.getIndex()!
    const oldNormals = before.getAttribute('normal')
    const oldPos = before.getAttribute('position')
    const geo = applyFloorBandColors(before.clone(), 3, cycleOf(3), 6)
    const normals = geo.getAttribute('normal')
    const pos = geo.getAttribute('position')
    expect(normals.count).toBe(index.count)
    for (let n = 0; n < index.count; n++) {
      const v = index.getX(n)
      expect([pos.getX(n), pos.getY(n), pos.getZ(n)]).toEqual([
        oldPos.getX(v),
        oldPos.getY(v),
        oldPos.getZ(v),
      ])
      expect([normals.getX(n), normals.getY(n), normals.getZ(n)]).toEqual([
        oldNormals.getX(v),
        oldNormals.getY(v),
        oldNormals.getZ(v),
      ])
    }
  })

  it('keeps the size of the building', () => {
    const geo = applyFloorBandColors(SHAPES.box!(6, 3), 3, cycleOf(3), 6)
    geo.computeBoundingBox()
    expect(geo.boundingBox?.min.y).toBeCloseTo(-3)
    expect(geo.boundingBox?.max.y).toBeCloseTo(3)
  })

  it('gives back the old geometry: it is disposed, and the new one is not', () => {
    const old = SHAPES.box!(6, 3)
    const disposed: string[] = []
    old.addEventListener('dispose', () => disposed.push('old'))
    const geo = applyFloorBandColors(old, 3, cycleOf(3), 6)
    geo.addEventListener('dispose', () => disposed.push('new'))
    expect(geo).not.toBe(old)
    expect(disposed).toEqual(['old'])
  })

  it('still lets a ray hit the building', () => {
    const geo = applyFloorBandColors(SHAPES.box!(6, 3), 3, cycleOf(3), 6)
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial())
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 0, 10), new THREE.Vector3(0, 0, -1))
    expect(ray.intersectObject(mesh)).toHaveLength(2)
  })

  it('returns the geometry as it is when it has no positions', () => {
    const geo = new THREE.BufferGeometry()
    expect(applyFloorBandColors(geo, 1, [], 1)).toBe(geo)
  })

  it('uses the default colour for floors without a visibility (an interface has no nodes)', () => {
    const geo = applyFloorBandColors(SHAPES.cylinder!(6, 3), 3, [], 6)
    for (const { colours } of triangles(geo)) {
      expect(colours[0]).toEqual(expectedFloats(VISIBILITY_HEX.public))
    }
  })
})

describe('applyFloorBandColors', () => {
  it('adds color attribute to a box geometry', () => {
    let geo: THREE.BufferGeometry = new THREE.BoxGeometry(2, 6, 2, 1, 3, 1)
    const visibilities = ['public', 'private', 'protected']

    geo = applyFloorBandColors(geo, 3, visibilities, 6)

    const colorAttr = geo.getAttribute('color')
    expect(colorAttr).toBeDefined()
    expect(colorAttr.count).toBe(geo.getAttribute('position').count)
  })

  it('assigns correct colors based on vertex Y position', () => {
    // Simple geometry: 2 height segments, 2 floors
    let geo: THREE.BufferGeometry = new THREE.BoxGeometry(1, 4, 1, 1, 2, 1)
    const visibilities = ['private', 'public']

    geo = applyFloorBandColors(geo, 2, visibilities, 4)

    // A triangle is in the bottom half when its middle is: the bottom floor is private
    for (const tri of triangles(geo)) {
      const expected = tri.middleY < 0 ? VISIBILITY_HEX.private : VISIBILITY_HEX.public
      expect(tri.colours[0]).toEqual(expectedFloats(expected))
    }
  })

  it('handles single floor (all same color)', () => {
    let geo: THREE.BufferGeometry = new THREE.BoxGeometry(1, 3, 1, 1, 1, 1)
    geo = applyFloorBandColors(geo, 1, ['protected'], 3)

    const colorAttr = geo.getAttribute('color')
    for (let i = 0; i < colorAttr.count; i++) {
      expect([colorAttr.getX(i), colorAttr.getY(i), colorAttr.getZ(i)]).toEqual(
        expectedFloats(VISIBILITY_HEX.protected)
      )
    }
  })

  it('uses default color for undefined visibility', () => {
    let geo: THREE.BufferGeometry = new THREE.BoxGeometry(1, 3, 1, 1, 1, 1)
    geo = applyFloorBandColors(geo, 1, [undefined], 3)

    const colorAttr = geo.getAttribute('color')
    // A method without a visibility is shown as public
    expect([colorAttr.getX(0), colorAttr.getY(0), colorAttr.getZ(0)]).toEqual(
      expectedFloats(VISIBILITY_HEX.public)
    )
  })

  it('uses the default colour for a word that is no visibility, not an inherited property', () => {
    let geo: THREE.BufferGeometry = new THREE.BoxGeometry(1, 3, 1, 1, 1, 1)
    geo = applyFloorBandColors(geo, 1, ['toString'], 3)

    const colorAttr = geo.getAttribute('color')
    expect([colorAttr.getX(0), colorAttr.getY(0), colorAttr.getZ(0)]).toEqual(
      expectedFloats(VISIBILITY_HEX.public)
    )
  })

  it('writes the colour a room of the same visibility has: both are the palette hex in linear', () => {
    let geo: THREE.BufferGeometry = new THREE.BoxGeometry(1, 3, 1, 1, 1, 1)
    geo = applyFloorBandColors(geo, 1, ['public'], 3)
    const room = new THREE.Color(VISIBILITY_HEX.public)
    const colorAttr = geo.getAttribute('color')
    expect(colorAttr.getX(0)).toBeCloseTo(room.r, 6)
    expect(colorAttr.getY(0)).toBeCloseTo(room.g, 6)
    expect(colorAttr.getZ(0)).toBeCloseTo(room.b, 6)
  })
})
