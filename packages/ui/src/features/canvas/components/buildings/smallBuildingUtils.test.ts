import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { IVMNode } from '../../../../shared/types'
import { buildEdgeLines, smallBuildingKind } from './smallBuildingUtils'

const node = (type: IVMNode['type'], methodCount?: number): IVMNode => ({
  id: 'x',
  type,
  lod: 4,
  position: { x: 0, y: 0, z: 0 },
  metadata: { label: 'x', path: 'x', properties: { methodCount } },
})

describe('smallBuildingKind', () => {
  it('batches variables, enums and interfaces without methods, and nothing else', () => {
    expect(smallBuildingKind(node('variable'))).toBe('variable')
    expect(smallBuildingKind(node('enum'))).toBe('enum')
    expect(smallBuildingKind(node('interface', 0))).toBe('interface')
    expect(smallBuildingKind(node('interface', 2))).toBeNull()
    expect(smallBuildingKind(node('class'))).toBeNull()
  })
})

describe('buildEdgeLines', () => {
  const building = (x: number, color: string) => ({
    id: `b${x}`,
    position: [x, 1, 0] as [number, number, number],
    scale: [2, 2, 2] as [number, number, number],
    color,
  })
  const box = new THREE.BoxGeometry(1, 1, 1)

  it('draws the 12 edges of each box, at its place and size', () => {
    const lines = buildEdgeLines(box, [building(0, '#ff0000'), building(10, '#00ff00')], null)
    expect(lines.getAttribute('position').count).toBe(2 * 12 * 2)
    lines.computeBoundingBox()
    expect(lines.boundingBox?.min.toArray()).toEqual([-1, 0, -1])
    expect(lines.boundingBox?.max.toArray()).toEqual([11, 2, 1])
  })

  it('gives each building its own color, or all the same one', () => {
    const buildings = [building(0, '#ff0000'), building(10, '#00ff00')]
    const colorsOf = (color: string | null) => {
      const colors = buildEdgeLines(box, buildings, color).getAttribute('color')
      return [0, 24].map((i) => [colors.getX(i), colors.getY(i), colors.getZ(i)])
    }
    expect(colorsOf(null)).toEqual([
      [1, 0, 0],
      [0, 1, 0],
    ])
    expect(colorsOf('#ffffff')).toEqual([
      [1, 1, 1],
      [1, 1, 1],
    ])
  })
})
