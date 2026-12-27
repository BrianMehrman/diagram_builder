/**
 * Where a flight makes the camera look
 *
 * Orbit controls turn the camera toward the store's target by themselves; fly controls do not,
 * so a flight in fly mode would move the camera and leave it looking the old way. A flight says
 * here where it looks, and `useFlightLook` turns the camera for as long as the flight lasts.
 * Nothing is asked of the camera when no flight has been started.
 */

import { create } from 'zustand'
import type { Position3D } from '../../../shared/types'

interface FlightLookState {
  /** The point the running flight ends up looking at; null when no flight asked for a turn */
  target: Position3D | null
  /** The flight has arrived: the camera turns to the target exactly, once */
  arrived: boolean
  begin: (target: Position3D) => void
  arrive: () => void
  clear: () => void
}

export const useFlightLook = create<FlightLookState>((set) => ({
  target: null,
  arrived: false,
  begin: (target) => set({ target, arrived: false }),
  arrive: () => set((state) => (state.target ? { arrived: true } : state)),
  clear: () => set({ target: null, arrived: false }),
}))
