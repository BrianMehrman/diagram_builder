/**
 * SkyEdge Utilities
 *
 * Pure utility functions for the SkyEdge component:
 * height, color, visibility, and dash style.
 */

import type { IVMEdge } from '../../../shared/types'

/**
 * Type-based Y-height for the bezier arc peak.
 * Method-call edges arc at Y=40.
 */
export function getSkyEdgeHeight(edgeType: IVMEdge['type']): number {
  switch (edgeType) {
    case 'calls':
      return 40
    default:
      return 0
  }
}

/** Edge color by type. Method calls = green. */
export function getSkyEdgeColor(edgeType: IVMEdge['type']): string {
  switch (edgeType) {
    case 'calls':
      return '#34d399'
    default:
      return '#6b7280'
  }
}

/**
 * Whether an edge is a sky edge that the current LOD level shows. What the user has switched off
 * is left out before, by the edge filter.
 */
export function isSkyEdgeVisible(edgeType: IVMEdge['type'], lodLevel: number): boolean {
  return lodLevel >= 2 && edgeType === 'calls'
}

/** Whether the edge should render as a dashed line. None currently. */
export function isSkyEdgeDashed(_edgeType: IVMEdge['type']): boolean {
  return false
}
