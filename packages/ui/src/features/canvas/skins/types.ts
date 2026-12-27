import type React from 'react'
import type { IVMGraph } from '../../../shared/types'
import type { AtmosphereOverlayKey } from '../store'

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

/** What the panels say, where the same setting looks different in each skin */
export interface SkinTexts {
  /** What a class is: its height can be chosen */
  structure: string
  /** The switches of the indicators */
  indicators: Record<AtmosphereOverlayKey, { label: string; description: string }>
  /** The legend of the edges above the ground */
  overhead: { title: string; calls: string; composes: string }
}

/**
 * A visual language for the one canonical layout.
 * A skin changes geometry, never node positions.
 */
export interface SceneSkin {
  id: SkinId
  label: string
  icon: string
  description: string
  texts: SkinTexts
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
