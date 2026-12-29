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
import { ApiClientError } from '../../../../shared/utils/api-client'
import type { IVMGraph } from '../../../../shared/types'
import { parsePlacement, type CityPlacement, type Placement } from '../../layout/placementMemory'
import { useToastStore } from '../../../feedback/toastStore'
import { useCanvasStore } from '../../store'
import { findStoreProblem } from './placementLimits'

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

/** Waits before each new try after a failed save; so at most 3 more */
export const RETRY_DELAYS_MS = [2000, 4000, 8000]

/** A network error or a server error may pass; the others (400, 401, 403, 413) will not */
const isRetryable = (error: unknown) => !(error instanceof ApiClientError) || error.status >= 500

interface Tries {
  repositoryId: string | null
  /** Retries used so far for this repository */
  used: number
  timer: ReturnType<typeof setTimeout> | null
}

/** Saves the city once when the repository has none yet, and continues with the stored one */
export function useSavePlacement(graph: IVMGraph, city: Placement | null): void {
  const placement = useCanvasStore((s) => s.placement)
  const resolver = useCanvasStore((s) => s.resolver)
  const setPlacement = useCanvasStore((s) => s.setPlacement)
  // Set while a save is under way or done; cleared when one is waiting to be tried again
  const savedForRef = useRef<string | null>(null)
  const triesRef = useRef<Tries>({ repositoryId: null, used: 0, timer: null })
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    const tries = triesRef.current
    return () => {
      isMountedRef.current = false
      if (tries.timer) clearTimeout(tries.timer)
      tries.timer = null
    }
  }, [])

  useEffect(() => {
    const tries = triesRef.current
    // Another repository: forget the retries of the one before
    if (tries.repositoryId !== (placement?.repositoryId ?? null)) {
      if (tries.timer) clearTimeout(tries.timer)
      Object.assign(tries, { repositoryId: placement?.repositoryId ?? null, used: 0, timer: null })
    }
    // `placement` is null when loading failed: saving could replace a remembered city for everybody
    if (!placement || placement.isOwn || !city || city.plots.length === 0) return
    // Not the city around one selected node, which can have more in it
    if (graph !== resolver?.getTier(SemanticTier.Symbol)) return
    const { repositoryId } = placement
    // Under way, done, or waiting for its next try: a new graph object changes none of that
    if (savedForRef.current === repositoryId || tries.timer) return
    savedForRef.current = repositoryId

    // Once per repository, as `savedForRef` is set: the same city is not told again
    const tooLarge = findStoreProblem(city)
    if (tooLarge) {
      console.warn(`The city is too large to remember (${tooLarge})`)
      useToastStore.getState().showToast({
        type: 'warning',
        title: 'This city is too large to remember',
        message: 'The next import of this codebase will plan its city again.',
        duration: 8000,
      })
      return
    }

    const isStillOpen = () =>
      isMountedRef.current &&
      useCanvasStore.getState().placement?.repositoryId === repositoryId &&
      !useCanvasStore.getState().placement?.isOwn

    const save = () => {
      savedForRef.current = repositoryId
      graphApi
        .savePlacement(repositoryId, city)
        .then(({ own }) => {
          // Someone else may have saved first: then theirs is the city
          const memory = parsePlacement(own)
          const isOpen =
            isMountedRef.current &&
            useCanvasStore.getState().placement?.repositoryId === repositoryId
          if (memory && isOpen) setPlacement({ repositoryId, memory, isOwn: true })
        })
        .catch((error: unknown) => {
          const delay = RETRY_DELAYS_MS[tries.used]
          if (!isRetryable(error) || delay === undefined || !isStillOpen()) {
            console.warn('Could not save the placement of the city', error)
            return
          }
          tries.used += 1
          savedForRef.current = null
          tries.timer = setTimeout(() => {
            tries.timer = null
            // The city of a repository that is no longer open is never saved
            if (isStillOpen()) save()
          }, delay)
        })
    }
    save()
  }, [graph, city, placement, resolver, setPlacement])
}
