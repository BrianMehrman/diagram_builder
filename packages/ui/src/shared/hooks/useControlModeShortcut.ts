import { useEffect } from 'react'
import { useCanvasStore } from '../../features/canvas/store'

/**
 * C toggles between Orbit and Fly, for pages that show the canvas without the global shortcuts.
 * Not for use beside `useGlobalKeyboardShortcuts`: both would toggle, and nothing would change.
 */
export function useControlModeShortcut(): void {
  const toggleControlMode = useCanvasStore((state) => state.toggleControlMode)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'c' || event.ctrlKey || event.metaKey || event.altKey) return
      if (['INPUT', 'TEXTAREA'].includes((event.target as HTMLElement).tagName)) return
      event.preventDefault()
      toggleControlMode()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [toggleControlMode])
}
