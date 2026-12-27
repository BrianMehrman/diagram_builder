/**
 * The skin a person chose, kept in the browser. A skin that comes from a link is only shown,
 * not remembered: opening someone else's link must not change what you see tomorrow.
 */

import { useCanvasStore } from '../store'
import type { SkinId } from './types'

const STORAGE_KEY = 'diagram-builder:skin'

export const isSkinId = (value: unknown): value is SkinId =>
  value === 'architect' || value === 'gardener'

/** Null when nothing is remembered, or the browser does not allow it */
export function loadSkin(): SkinId | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return isSkinId(value) ? value : null
  } catch {
    return null
  }
}

/** Shows a skin and remembers it */
export function chooseSkin(skin: SkinId): void {
  useCanvasStore.getState().setActiveSkin(skin)
  try {
    localStorage.setItem(STORAGE_KEY, skin)
  } catch {
    // Private windows can refuse to store: the skin still changes
  }
}
