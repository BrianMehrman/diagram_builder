/**
 * useSharedViewpointLink
 *
 * On page load, opens the viewpoint in a `?viewpoint=` link: moves the camera and sets the
 * level of detail and the edge filter. A damaged link shows an error and the page loads as usual.
 *
 * Call it after `useCanvasUrlSync`, so the shared camera replaces the one in the address.
 * The canvas frames the whole city once its layout is ready; the hold flag keeps that from
 * undoing the shared camera.
 */

import { useEffect, useRef } from 'react'
import { useCanvasStore } from '../canvas/store'
import { useEdgeFilterStore } from '../canvas/edgeFilterStore'
import { useToastStore } from '../feedback'
import { decodeViewpointParam } from './shareLink'

export function useSharedViewpointLink(): void {
  const handled = useRef(false)

  useEffect(() => {
    // Strict mode runs effects twice in development; a link is opened once
    if (handled.current) return
    handled.current = true

    const param = new URLSearchParams(window.location.search).get('viewpoint')
    if (param === null) return

    const result = decodeViewpointParam(param)
    if (!result.ok) {
      console.error('Shared viewpoint link rejected:', result.error)
      useToastStore
        .getState()
        .showError('Link not opened', `This viewpoint link is damaged. ${result.error}`)
      return
    }

    const { viewpoint } = result
    const canvas = useCanvasStore.getState()
    canvas.setCameraPosition(viewpoint.cameraPosition)
    canvas.setCameraTarget(viewpoint.cameraTarget)
    if (viewpoint.filters?.lodLevel !== undefined) canvas.setLodLevel(viewpoint.filters.lodLevel)
    if (viewpoint.filters?.edges) {
      useEdgeFilterStore.getState().openLinkedFilter(viewpoint.filters.edges)
    }
    canvas.setHoldCameraForSharedLink(true)

    useToastStore.getState().showSuccess('Viewpoint opened', viewpoint.name)
  }, [])
}
