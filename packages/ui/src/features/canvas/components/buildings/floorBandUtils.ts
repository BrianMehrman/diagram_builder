/**
 * Floor Band Utilities
 *
 * Height calculation, visibility colors and vertex color application for class-like buildings.
 */

import * as THREE from 'three'
import { FLOOR_HEIGHT, getBuildingHeight } from '../../views/heightUtils'
import { VISIBILITY_HEX } from '../../visibilityPalette'
import type { IVMNode } from '../../../../shared/types'

/**
 * RGB triplets for method visibility floor bands, from the palette. Vertex colours are read as
 * linear colour, and `new THREE.Color(hex)` converts the hex from sRGB the same way a material
 * does, so a floor band and a room of the same visibility have the same colour.
 */
const rgbOf = (hex: string): [number, number, number] => {
  const { r, g, b } = new THREE.Color(hex)
  return [r, g, b]
}

export const VISIBILITY_COLORS: Record<string, [number, number, number]> = {
  public: rgbOf(VISIBILITY_HEX.public),
  private: rgbOf(VISIBILITY_HEX.private),
  protected: rgbOf(VISIBILITY_HEX.protected),
  static: rgbOf(VISIBILITY_HEX.static),
}

/** A method with no visibility set is shown as public, as the parser and the rooms do */
const DEFAULT_VISIBILITY: [number, number, number] = rgbOf(VISIBILITY_HEX.public)

/**
 * The glow of a selected building. On floor bands it is white: a glow in the colour of the
 * building would turn protected pink and private blue.
 */
export function selectionGlow(hasFloorBands: boolean, color: string, intensity: number) {
  return hasFloorBands ? { color: '#ffffff', intensity: 0.12 } : { color, intensity }
}

/**
 * Calculate building height using log scale based on method count.
 * Falls back to depth-based height when methodCount is 0 or undefined.
 */
export function getLogScaledHeight(
  methodCount: number | undefined,
  depth: number | undefined
): number {
  if (methodCount !== undefined && methodCount > 0) {
    return Math.max(Math.log2(methodCount + 1), 1) * FLOOR_HEIGHT
  }
  return getBuildingHeight(depth)
}

/**
 * Number of visible floor bands. Minimum 1 ("lobby" floor).
 */
export function getFloorCount(methodCount: number | undefined): number {
  return Math.max(methodCount ?? 0, 1)
}

/**
 * Number of floors a class building has. The height of a building comes from the `methodCount` of
 * its node, so the floors follow it: the building does not change when the method nodes are added.
 * Without a count on the node (no data, or a test graph) the method nodes give it. The two can
 * differ in old imports: the floors then still follow the node, and a floor without a method node
 * has the default colour, a method node without a floor is not shown outside.
 */
export function getBandCount(node: IVMNode, methods: readonly IVMNode[] | undefined): number {
  const stored = getMethodCount(node)
  return stored > 0 ? stored : (methods?.length ?? 0)
}

/**
 * Apply per-floor visibility-based vertex colors to a geometry.
 *
 * Works with box, cone, and cylinder geometries — all use Y axis for height. The geometries share
 * their vertices between neighbouring floors, so colouring the vertices would fade one floor into
 * the next. The geometry is therefore made non-indexed and each triangle gets one flat colour:
 * that of the floor its middle is in. The normals stay as they were, per vertex.
 *
 * Returns the geometry to use, and disposes the one it was given: dispose the result, not the
 * argument. A geometry without positions is returned as it is.
 */
export function applyFloorBandColors(
  geometry: THREE.BufferGeometry,
  floorCount: number,
  visibilities: ReadonlyArray<string | undefined>,
  totalHeight: number
): THREE.BufferGeometry {
  if (!geometry.getAttribute('position')) return geometry

  const flat = geometry.index ? geometry.toNonIndexed() : geometry
  const posAttr = flat.getAttribute('position')
  const colors = new Float32Array(posAttr.count * 3)
  const halfHeight = totalHeight / 2

  for (let tri = 0; tri + 2 < posAttr.count; tri += 3) {
    const middleY = (posAttr.getY(tri) + posAttr.getY(tri + 1) + posAttr.getY(tri + 2)) / 3
    // Map y from [-halfHeight, halfHeight] to floor index [0, floorCount-1]; the faces at the
    // very bottom and top belong to the lowest and the highest floor
    const normalized = (middleY + halfHeight) / totalHeight
    const floorIndex = Math.max(Math.min(Math.floor(normalized * floorCount), floorCount - 1), 0)

    const vis = visibilities[floorIndex]
    const rgb =
      vis !== undefined && Object.hasOwn(VISIBILITY_COLORS, vis)
        ? VISIBILITY_COLORS[vis]
        : undefined
    const [r, g, b] = rgb ?? DEFAULT_VISIBILITY
    for (let corner = 0; corner < 3; corner++) {
      const at = (tri + corner) * 3
      colors[at] = r
      colors[at + 1] = g
      colors[at + 2] = b
    }
  }

  flat.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  if (flat !== geometry) geometry.dispose()
  return flat
}

/**
 * Extract method count from a IVMNode.
 *
 * Checks (in order): explicit methodCount field, metadata.methods (number or array length).
 * Returns 0 when no method data is available.
 */
export function getMethodCount(node: IVMNode): number {
  const mc = node.metadata.properties?.methodCount
  if (typeof mc === 'number' && mc > 0) return mc
  const metaMethods = node.metadata.properties?.methods
  if (typeof metaMethods === 'number') return metaMethods
  if (Array.isArray(metaMethods)) return metaMethods.length
  return 0
}
