/**
 * InteriorHost
 *
 * Decides which structures show their interior and how much, for both skins. Only the few near
 * the camera (nearest first, never more than a fixed number) are in it, so the cost does not
 * grow with the city. In x-ray mode the same ones show from outside, from further away, at full.
 *
 * The camera moves every frame, but the choice is made ten times a second, and the fade of each
 * structure is written only when its steps change: the city is not drawn again for it.
 */

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { distanceToEnvelope } from '../../hooks/structureEnvelopes'
import { chooseInteriors, INTERIOR_CHOICE, XRAY_CHOICE } from '../../interior/interiorSelection'
import { interiorStructures, type InteriorStructure } from '../../interior/interiorStructures'
import { membraneCrossFade, WALL_REST } from '../../interior/membraneCrossFade'
import { useMembrane, type Membrane } from '../../interior/membraneStore'
import { useSkin } from '../../skins'
import { useCanvasStore } from '../../store'
import type { SceneSkin } from '../../skins/types'
import type { IVMGraph } from '../../../../shared/types'

// For browser tests: which structures show their interior, and how much (DEV only)
declare global {
  interface Window {
    __membraneStore?: typeof useMembrane.getState
  }
}

/** The choice is made this often (seconds), as the view mode is read */
export const INTERIOR_INTERVAL_S = 0.1

/** The fade moves in this many steps: a step is what makes the few near structures draw again */
const FADE_STEPS = 24

const inSteps = (value: number): number => Math.round(value * FADE_STEPS) / FADE_STEPS

/** One step of the fade of one structure, with the wall that goes with it */
export function toMembrane(interiorFade: number): Membrane {
  const interior = inSteps(interiorFade)
  return { interior, wall: 1 - interior * (1 - WALL_REST) }
}

const isSame = (a: Membrane | undefined, b: Membrane): boolean =>
  a !== undefined && a.interior === b.interior && a.wall === b.wall

export function InteriorHost({ graph }: { graph: IVMGraph }) {
  const skin = useSkin()
  // The city is laid out from a tier without methods; the interiors need the full graph
  const fullGraph = useCanvasStore((s) => s.parseResult?.graph ?? graph)
  const structures = useMemo(() => interiorStructures(fullGraph), [fullGraph])
  const shown = useMembrane((s) => s.shown)

  useEffect(() => {
    if (!import.meta.env.DEV) return
    window.__membraneStore = useMembrane.getState
    return () => {
      delete window.__membraneStore
    }
  }, [])

  // The city is gone (another layout, or no codebase): nothing is near anything
  useEffect(() => () => useMembrane.getState().clear(), [])

  const chosen = useRef<readonly string[]>([])
  const lastChoice = useRef(-Infinity)

  useFrame(({ clock }) => {
    const { camera, envelopes, isXRayMode, xrayOpacity } = useCanvasStore.getState()
    const { fades, update } = useMembrane.getState()
    if (clock.elapsedTime - lastChoice.current >= INTERIOR_INTERVAL_S) {
      lastChoice.current = clock.elapsedTime
      chosen.current = chooseInteriors(
        envelopes,
        camera.position,
        isXRayMode ? XRAY_CHOICE : INTERIOR_CHOICE,
        (id) => structures.has(id)
      )
    }

    const next = new Map<string, Membrane>()
    let changed = chosen.current.length !== fades.size
    for (const id of chosen.current) {
      const envelope = envelopes.byId.get(id)
      if (!envelope) continue
      const own = isXRayMode
        ? { interior: 1, wall: xrayOpacity }
        : toMembrane(membraneCrossFade(distanceToEnvelope(camera.position, envelope)).interiorFade)
      const before = fades.get(id)
      // Keep the object that is already there, so only a changed structure notices
      next.set(id, before && isSame(before, own) ? before : own)
      if (!before || before !== next.get(id)) changed = true
    }
    if (changed || next.size !== fades.size) update(next)
  })

  return (
    <group name="interiors">
      {[...shown].map((id) => {
        const structure = structures.get(id)
        return structure ? (
          <InteriorSlot key={id} id={id} structure={structure} skin={skin} graph={fullGraph} />
        ) : null
      })}
    </group>
  )
}

interface InteriorSlotProps {
  id: string
  structure: InteriorStructure
  skin: SceneSkin
  graph: IVMGraph
}

/** One structure's interior. Only this slot draws again when its own fade changes. */
function InteriorSlot({ id, structure, skin, graph }: InteriorSlotProps) {
  const fade = useMembrane((s) => s.fades.get(id))
  const envelope = useCanvasStore((s) => s.envelopes.byId.get(id))
  if (!fade || !envelope || fade.interior <= 0) return null
  return (
    <skin.Interior
      node={structure.node}
      graph={graph}
      crossFade={fade.interior}
      envelope={envelope}
      methods={structure.methods}
      hiddenCount={structure.hiddenCount}
      wallOpacity={fade.wall}
    />
  )
}
