/**
 * Gives geometries and materials back to the graphics card
 *
 * The scene disposes what it made itself from JSX. What a component makes with `new THREE…` and
 * passes as a prop or in a <primitive> is the component's own: without this it stays on the
 * graphics card each time the scene is drawn anew, as on every change of the skin.
 */

import { useEffect } from 'react'

interface Disposable {
  dispose: () => void
}

/** Disposes the resource when another one takes its place, and when the component goes away */
export function useDispose(resource: Disposable | null | undefined): void {
  useEffect(() => () => resource?.dispose(), [resource])
}
