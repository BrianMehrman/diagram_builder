/**
 * useCanvasUrlSync
 *
 * Two-way sync between URL query params and canvas store state.
 *
 * On mount: reads layout/camera params from URL and applies to store.
 * On change: debounced 500ms write back to URL via history.replaceState.
 *
 * Params managed: layout, skin, cx/cy/cz (camera position), tx/ty/tz (camera target), and
 * hide/dir/touch (the edge filter).
 * Without a skin in the URL, the one the person chose last is used.
 * LOD is omitted — it derives from camera distance automatically.
 */

import { useEffect, useRef } from 'react'
import { isSkinId, loadSkin } from '../../features/canvas/skins/skinPreference'
import { useCanvasStore } from '../../features/canvas/store'
import type { EdgeFilter } from '../../features/canvas/edgeFilter'
import { readFilterParams, writeFilterParams } from '../../features/canvas/edgeFilterParams'
import { useEdgeFilterStore } from '../../features/canvas/edgeFilterStore'

const DEBOUNCE_MS = 500

function parseFloatOrNull(value: string | null): number | null {
  if (value === null) return null
  const n = parseFloat(value)
  return isFinite(n) ? n : null
}

function buildUrlParams(
  layout: string,
  skin: string,
  position: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number },
  filter: EdgeFilter
): string {
  const params = new URLSearchParams()
  params.set('layout', layout)
  params.set('skin', skin)
  params.set('cx', position.x.toFixed(2))
  params.set('cy', position.y.toFixed(2))
  params.set('cz', position.z.toFixed(2))
  params.set('tx', target.x.toFixed(2))
  params.set('ty', target.y.toFixed(2))
  params.set('tz', target.z.toFixed(2))
  writeFilterParams(params, filter)
  return `${window.location.pathname}?${params.toString()}`
}

export function useCanvasUrlSync(): void {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // On mount: read URL and apply to store
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)

    const layout = params.get('layout')
    if (layout === 'city' || layout === 'basic3d') {
      useCanvasStore.getState().setActiveLayout(layout)
    }

    const linkedSkin = params.get('skin')
    const skin = isSkinId(linkedSkin) ? linkedSkin : loadSkin()
    if (skin) useCanvasStore.getState().setActiveSkin(skin)

    const cx = parseFloatOrNull(params.get('cx'))
    const cy = parseFloatOrNull(params.get('cy'))
    const cz = parseFloatOrNull(params.get('cz'))
    if (cx !== null && cy !== null && cz !== null) {
      useCanvasStore.getState().setCameraPosition({ x: cx, y: cy, z: cz })
    }

    const tx = parseFloatOrNull(params.get('tx'))
    const ty = parseFloatOrNull(params.get('ty'))
    const tz = parseFloatOrNull(params.get('tz'))
    if (tx !== null && ty !== null && tz !== null) {
      useCanvasStore.getState().setCameraTarget({ x: tx, y: ty, z: tz })
    }

    const filter = readFilterParams(params)
    if (filter) useEdgeFilterStore.getState().openLinkedFilter(filter)
  }, [])

  // On state change: debounced write to URL
  useEffect(() => {
    const write = () => {
      const { activeLayout, activeSkin, camera } = useCanvasStore.getState()
      const url = buildUrlParams(
        activeLayout,
        activeSkin,
        camera.position,
        camera.target,
        useEdgeFilterStore.getState().filter
      )
      const currentUrl = `${window.location.pathname}${window.location.search}`
      if (url !== currentUrl) {
        history.replaceState(null, '', url)
      }
      timerRef.current = null
    }
    const schedule = () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
      }
      timerRef.current = setTimeout(write, DEBOUNCE_MS)
    }

    const unsubscribeCanvas = useCanvasStore.subscribe(schedule)
    const unsubscribeFilter = useEdgeFilterStore.subscribe((state, previous) => {
      if (state.filter !== previous.filter) schedule()
    })

    return () => {
      unsubscribeCanvas()
      unsubscribeFilter()
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [])
}
