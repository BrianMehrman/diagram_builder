/**
 * Placement sync
 *
 * Loads the remembered city of a repository from the server, and saves a new one. Everybody who
 * opens an import sees the same city, and the next import of the same source continues from it.
 * Without it (an older API, no connection) the city is planned from nothing, as always.
 */

import { useEffect, useRef } from 'react'
import { SemanticTier } from '@diagram-builder/core'
import { graph as graphApi } from '../../../../shared/api/endpoints'
import type { IVMGraph } from '../../../../shared/types'
import type { CityPlan } from '../../layout/engines/districtPlacement'
import { parsePlacement, toPlacement, type CityPlacement } from '../../layout/placementMemory'
import { useCanvasStore } from '../../store'

/** The server accepts 1 MB. A city of about 11,000 files is larger than this. */
const MAX_BYTES = 900_000

/** Null when it cannot be loaded. Never throws: the city can be drawn without it. */
export async function loadPlacement(repositoryId: string): Promise<CityPlacement | null> {
  try {
    const answer = await graphApi.getPlacement(repositoryId)
    if (!('own' in answer && 'previous' in answer)) return null
    const own = parsePlacement(answer.own)
    return {
      repositoryId,
      memory: own ?? parsePlacement(answer.previous),
      isOwn: own !== null,
    }
  } catch (error) {
    console.warn('Could not load the placement of the city', error)
    return null
  }
}

/** Saves the city once when the repository has none yet, and continues with the stored one */
export function useSavePlacement(graph: IVMGraph, plan: CityPlan | null): void {
  const placement = useCanvasStore((s) => s.placement)
  const resolver = useCanvasStore((s) => s.resolver)
  const setPlacement = useCanvasStore((s) => s.setPlacement)
  const savedForRef = useRef<string | null>(null)

  useEffect(() => {
    // `placement` is null when loading failed: saving could replace a remembered city for everybody
    if (!placement || placement.isOwn || !plan || plan.plots.size === 0) return
    // Not the city around one selected node, which can have more in it
    if (graph !== resolver?.getTier(SemanticTier.Symbol)) return
    const { repositoryId } = placement
    if (savedForRef.current === repositoryId) return
    savedForRef.current = repositoryId

    const mine = toPlacement(plan)
    const bytes = new TextEncoder().encode(JSON.stringify(mine)).length
    if (bytes > MAX_BYTES) {
      console.warn(`The city is too large to remember (${bytes} bytes)`)
      return
    }

    graphApi
      .savePlacement(repositoryId, mine)
      .then(({ own }) => {
        // Someone else may have saved first: then theirs is the city
        const memory = parsePlacement(own)
        const isStillOpen = useCanvasStore.getState().placement?.repositoryId === repositoryId
        if (memory && isStillOpen) setPlacement({ repositoryId, memory, isOwn: true })
      })
      .catch((error: unknown) => console.warn('Could not save the placement of the city', error))
  }, [graph, plan, placement, resolver, setPlacement])
}
