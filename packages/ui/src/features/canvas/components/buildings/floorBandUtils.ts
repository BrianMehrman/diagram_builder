/**
 * Floor Band Utilities
 *
 * Height calculation, visibility colors, vertex color application,
 * and method child map builder for class-like buildings.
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
 * Apply per-floor visibility-based vertex colors to a geometry.
 *
 * Works with box, cone, and cylinder geometries — all use Y axis for height.
 * Vertices are mapped to floor indices based on their Y position.
 */
export function applyFloorBandColors(
  geometry: THREE.BufferGeometry,
  floorCount: number,
  visibilities: Array<string | undefined>,
  totalHeight: number
): void {
  const posAttr = geometry.getAttribute('position')
  if (!posAttr) return

  const count = posAttr.count
  const colors = new Float32Array(count * 3)
  const halfHeight = totalHeight / 2

  for (let i = 0; i < count; i++) {
    const y = posAttr.getY(i)
    // Map y from [-halfHeight, halfHeight] to floor index [0, floorCount-1]
    const normalized = (y + halfHeight) / totalHeight
    const floorIndex = Math.min(Math.floor(normalized * floorCount), floorCount - 1)

    const vis = visibilities[floorIndex]
    const rgb =
      vis !== undefined && Object.hasOwn(VISIBILITY_COLORS, vis)
        ? VISIBILITY_COLORS[vis]
        : undefined
    const [r, g, b] = rgb ?? DEFAULT_VISIBILITY
    colors[i * 3] = r
    colors[i * 3 + 1] = g
    colors[i * 3 + 2] = b
  }

  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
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

/**
 * Build a map from parent class ID to child method nodes.
 */
export function buildMethodChildMap(nodes: IVMNode[]): Map<string, IVMNode[]> {
  const map = new Map<string, IVMNode[]>()
  for (const node of nodes) {
    if (node.type === 'method' && node.parentId) {
      const existing = map.get(node.parentId)
      if (existing) {
        existing.push(node)
      } else {
        map.set(node.parentId, [node])
      }
    }
  }
  return map
}
