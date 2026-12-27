import type React from 'react'
import type { IVMGraph } from '../../../shared/types'

/** Registered visual languages. */
export type SkinId = 'architect' | 'gardener'

/** Props for the graph-driven skin layers. */
export interface SkinLayerProps {
  graph: IVMGraph
}

/** Props for the ground layer. */
export interface SkinGroundProps {
  width: number
  depth: number
  opacity: number
}

/**
 * A visual language for the one canonical layout.
 * A skin changes geometry, never node positions.
 */
export interface SceneSkin {
  id: SkinId
  label: string
  /** Structures: one per node (buildings / trees). */
  Structures: React.ComponentType<SkinLayerProps>
  /** Overhead: call edges (sky wires / vines). */
  Overhead: React.ComponentType<SkinLayerProps>
  /** Underground: import and inheritance edges (pipes / roots). */
  Underground: React.ComponentType<SkinLayerProps>
  /** Atmosphere: metadata indicators (cranes, smog, and so on). */
  Atmosphere: React.ComponentType<SkinLayerProps>
  /** Ground treatment (plaza / meadow). */
  Ground: React.ComponentType<SkinGroundProps>
}
