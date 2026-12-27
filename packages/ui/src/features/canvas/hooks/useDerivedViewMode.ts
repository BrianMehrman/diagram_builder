/**
 * useDerivedViewMode Hook
 *
 * Keeps the store's `viewMode` in step with where the camera is: over the city, inside a
 * structure, or deep inside one. Also publishes the box of every structure, which flights use
 * to end inside one. Must be called from within the R3F Canvas tree, next to the LOD update.
 */

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useCanvasStore } from '../store'
import { placeNodes } from '../layouts/city/placedNodes'
import { buildIncomingEdgeCounts, detectBaseClasses } from '../views/inheritanceUtils'
import { deriveViewMode } from './deriveViewMode'
import { EMPTY_ENVELOPES, buildEnvelopeIndex, envelopesOf } from './structureEnvelopes'
import type { DistrictLayout } from '../layout/types'
import type { IVMGraph } from '../../../shared/types'

/** The camera moves every frame; a reading ten times a second is plenty for a label */
export const VIEW_MODE_INTERVAL_S = 0.1

/** Reads the camera and tells the store where it is. The store writes only on a change. */
export function syncViewMode(): void {
  const { activeLayout, camera, envelopes, setDerivedViewMode } = useCanvasStore.getState()
  // Only the city has structures to be inside of
  setDerivedViewMode(activeLayout === 'city' ? deriveViewMode(camera.position, envelopes) : 'city')
}

export function useDerivedViewMode(districts: DistrictLayout[], graph: IVMGraph): void {
  const encoding = useCanvasStore((s) => s.citySettings.heightEncoding)

  const envelopes = useMemo(() => {
    const nodeMap = new Map(graph.nodes.map((node) => [node.id, node]))
    const { placed } = placeNodes(districts, nodeMap, () => '')
    return buildEnvelopeIndex(
      envelopesOf(placed, {
        encoding,
        incomingEdgeCounts: buildIncomingEdgeCounts(graph.edges),
        baseClassIds: detectBaseClasses(graph.edges),
      })
    )
  }, [districts, graph, encoding])

  useEffect(() => {
    useCanvasStore.getState().setEnvelopes(envelopes)
    syncViewMode()
  }, [envelopes])

  useEffect(
    () => () => {
      // The city is gone (another layout took its place): there is nothing to be inside of
      const { setEnvelopes, setDerivedViewMode } = useCanvasStore.getState()
      setEnvelopes(EMPTY_ENVELOPES)
      setDerivedViewMode('city')
    },
    []
  )

  const lastReading = useRef(-Infinity)
  useFrame(({ clock }) => {
    if (clock.elapsedTime - lastReading.current < VIEW_MODE_INTERVAL_S) return
    lastReading.current = clock.elapsedTime
    syncViewMode()
  })
}
