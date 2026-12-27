/**
 * What the membrane is doing, per structure
 *
 * Only the few structures near the camera are in here. A building reads the fade of its own id
 * and nothing else, so the walls of one building fading does not draw the city again. It is a
 * store of its own because the canvas store has no room, and nothing else needs it.
 */

import { create } from 'zustand'

export interface Membrane {
  /** How much of the outer wall is left, 0 to 1 */
  wall: number
  /** How much of the interior shows, 0 to 1 */
  interior: number
}

const NO_STRUCTURES: ReadonlyMap<string, Membrane> = new Map()
const NONE_SHOWN: ReadonlySet<string> = new Set()
const SOLID = 1

interface MembraneState {
  /** Ids of the structures that are near. Replaced only when this set changes. */
  shown: ReadonlySet<string>
  fades: ReadonlyMap<string, Membrane>
  update: (fades: ReadonlyMap<string, Membrane>) => void
  clear: () => void
}

const sameIds = (a: ReadonlySet<string>, b: ReadonlyMap<string, Membrane>): boolean =>
  a.size === b.size && [...b.keys()].every((id) => a.has(id))

export const useMembrane = create<MembraneState>((set, get) => ({
  shown: NONE_SHOWN,
  fades: NO_STRUCTURES,
  update: (fades) =>
    set({ fades, shown: sameIds(get().shown, fades) ? get().shown : new Set(fades.keys()) }),
  clear: () => set({ shown: NONE_SHOWN, fades: NO_STRUCTURES }),
}))

/** How much of its outer wall a structure shows: 1 unless the camera is near */
export const useWallOpacity = (id: string): number =>
  useMembrane((state) => state.fades.get(id)?.wall ?? SOLID)
