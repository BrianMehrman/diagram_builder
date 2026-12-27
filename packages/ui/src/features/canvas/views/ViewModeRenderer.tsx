/**
 * ViewModeRenderer Component
 *
 * Draws the world of the active layout. It no longer swaps scenes by view mode: entering a
 * structure is the camera moving, and the same world is drawn before and after.
 */

import { useLayout } from '../layouts'

export function ViewModeRenderer() {
  const { engine } = useLayout()
  const LayoutView = engine.component
  return <LayoutView />
}
