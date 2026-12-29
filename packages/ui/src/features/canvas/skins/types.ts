import type React from 'react'
import type { IVMGraph, IVMNode } from '../../../shared/types'
import type { Envelope } from '../hooks/structureEnvelopes'
import type { InsideMethod } from '../interior/insideMethods'
import type { AtmosphereOverlayKey, ViewMode } from '../store'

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

/** Props for what a skin draws inside a structure */
export interface SkinInteriorProps {
  /** The structure: a class or an interface */
  node: IVMNode
  /** The full graph, with the methods that the layout of the city does not have */
  graph: IVMGraph
  /** How much of the interior shows: 0 is nothing, 1 is all */
  crossFade: number
  /** The box of the structure in the world: the interior fills it */
  envelope: Envelope
  /** The methods to draw in the order of the floors, public first; may be empty */
  methods: readonly InsideMethod[]
  /** How many more the structure has, on the floors above: they are counted and not drawn */
  hiddenCount: number
  /** How much of the outer wall is left, as the host decides it (it is also faint in x-ray) */
  wallOpacity: number
}

/** What the panels say, where the same setting looks different in each skin */
export interface SkinTexts {
  /** The whole scene, as the layout switcher names it */
  world: string
  /** Where the camera is: over everything, inside a structure, or deep inside one */
  views: Record<ViewMode, string>
  /** The levels of detail, from far (1) to near (5) */
  levels: readonly [string, string, string, string, string]
  /** What is dimmed in transit map mode */
  structures: string
  /** What a class is: its height can be chosen */
  structure: string
  /** The switches of the indicators */
  indicators: Record<AtmosphereOverlayKey, { label: string; description: string }>
  /** The legend of the edges above the ground */
  overhead: { title: string; calls: string; composes: string }
  /**
   * The legend of the method colours: its title, where they are drawn, and the row of the
   * constructor, which has a colour of its own only where the skin draws single methods
   */
  visibility: { title: string; where: string; constructorLabel: string }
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
  /**
   * Interior: what is inside a structure, drawn while the camera is near it (or in x-ray mode).
   * The one place where methods are drawn.
   */
  Interior: React.ComponentType<SkinInteriorProps>
  /** Ground treatment (plaza / meadow). */
  Ground: React.ComponentType<SkinGroundProps>
}
