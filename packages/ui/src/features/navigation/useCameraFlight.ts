/**
 * useCameraFlight Hook
 *
 * Provides smooth camera flight animation to navigate to nodes in the 3D graph
 *
 * Features:
 * - Smooth 1.5s ease-in-out animation
 * - ESC key cancels flight mid-animation
 * - Highlights target node on arrival (2s fade)
 * - Respects prefers-reduced-motion (instant teleport)
 * - Updates flight state for breadcrumb tracking
 */

import { useCallback, useRef, useEffect } from 'react'
import { useCanvasStore } from '../canvas/store'
import { deriveViewMode } from '../canvas/hooks/deriveViewMode'
import { useFlightLook } from '../canvas/hooks/flightLook'
import { planFlight } from './flightPlan'
import type { CameraView } from '../canvas/cityFraming'
import type { Position3D } from '../../shared/types'

/**
 * Animation configuration
 */
const ANIMATION_DURATION_MS = 1500 // 1.5 seconds per UX spec
const HIGHLIGHT_DURATION_MS = 2000 // 2 seconds highlight on arrival

/**
 * Ease-in-out cubic easing function
 *
 * Creates smooth acceleration at start and deceleration at end
 */
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

/**
 * Linearly interpolate between two positions
 */
function lerp(start: Position3D, end: Position3D, t: number): Position3D {
  return {
    x: start.x + (end.x - start.x) * t,
    y: start.y + (end.y - start.y) * t,
    z: start.z + (end.z - start.z) * t,
  }
}

/**
 * Return value from useCameraFlight hook
 */
interface UseCameraFlightReturn {
  /**
   * Fly camera to a node position. A method has no place of its own: the camera goes inside the
   * structure that holds it. Everything else is looked at from outside.
   */
  flyToNode: (nodeId: string, nodePosition?: Position3D) => void
  /** Fly camera to a view, without selecting anything (Home) */
  flyToView: (view: CameraView) => void
  /** Cancel current flight animation */
  cancelFlight: () => void
  /** Whether a flight is currently in progress */
  isFlying: boolean
}

/**
 * Hook for smooth camera flight animations to graph nodes
 *
 * Features:
 * - Smooth 1.5s ease-in-out animation
 * - ESC key cancels flight mid-animation
 * - Highlights target node on arrival (2s fade)
 * - Respects prefers-reduced-motion (instant teleport)
 * - Updates flight state for breadcrumb tracking
 */
export function useCameraFlight(): UseCameraFlightReturn {
  const setCamera = useCanvasStore((state) => state.setCamera)
  const setCameraTarget = useCanvasStore((state) => state.setCameraTarget)
  const selectNode = useCanvasStore((state) => state.selectNode)
  const setHighlightedNode = useCanvasStore((state) => state.setHighlightedNode)
  const setFlightState = useCanvasStore((state) => state.setFlightState)
  const isFlying = useCanvasStore((state) => state.isFlying)

  // Track animation frame ID for cleanup
  const animationFrameRef = useRef<number | null>(null)
  // Track highlight timeout for cleanup
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  /**
   * Cancel current flight animation
   */
  const cancelFlight = useCallback(() => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }
    useFlightLook.getState().clear()
    setFlightState(false, null)
  }, [setFlightState])

  /**
   * The camera has come to rest: say where it is before anything reacts to the arrival. The
   * view mode follows the camera on a timer, and what reacts to the selection (the tilt) must
   * not still see the mode of before the flight.
   */
  const settleCamera = useCallback((position: Position3D) => {
    const { envelopes, setDerivedViewMode } = useCanvasStore.getState()
    setDerivedViewMode(deriveViewMode(position, envelopes))
  }, [])

  /**
   * Handle arrival at target node
   */
  const handleArrival = useCallback(
    (nodeId: string, position: Position3D, selectedAtStart: string | null) => {
      settleCamera(position)
      setFlightState(false, null)
      animationFrameRef.current = null

      // What the user picked (or closed) during the flight stays
      if (useCanvasStore.getState().selectedNodeId !== selectedAtStart) return

      // Select the node
      selectNode(nodeId)

      // Highlight the node (glow effect)
      setHighlightedNode(nodeId)

      // Clear highlight after duration
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current)
      }
      highlightTimeoutRef.current = setTimeout(() => {
        setHighlightedNode(null)
        highlightTimeoutRef.current = null
      }, HIGHLIGHT_DURATION_MS)
    },
    [settleCamera, selectNode, setHighlightedNode, setFlightState]
  )

  /**
   * Move the camera to a view, with the animation (or at once for reduced motion)
   */
  const flyTo = useCallback(
    (view: CameraView, flightTargetId: string | null, onArrival: () => void) => {
      // Cancel any existing animation
      cancelFlight()

      // Fly controls do not turn the camera to the target by themselves: the flight asks for it
      const look = useFlightLook.getState()
      look.begin(view.target)

      // Check prefers-reduced-motion
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

      if (prefersReducedMotion) {
        // Instant teleport (no animation)
        setCamera(view)
        setCameraTarget(view.target)
        onArrival()
        look.arrive()
        return
      }

      // Set flight state for breadcrumb tracking
      setFlightState(true, flightTargetId)

      // Get starting position
      const startPosition = useCanvasStore.getState().camera.position
      const startTarget = useCanvasStore.getState().camera.target
      const startTime = performance.now()

      function animate(): void {
        const now = performance.now()
        const elapsed = now - startTime
        const progress = Math.min(elapsed / ANIMATION_DURATION_MS, 1)

        // Apply easing
        const easedProgress = easeInOutCubic(progress)

        // Interpolate position and target
        const currentPosition = lerp(startPosition, view.position, easedProgress)
        const currentTarget = lerp(startTarget, view.target, easedProgress)

        // Update camera
        setCamera({
          position: currentPosition,
          target: currentTarget,
        })
        setCameraTarget(currentTarget)

        if (progress < 1) {
          // Continue animation
          animationFrameRef.current = requestAnimationFrame(animate)
        } else {
          // Animation complete
          onArrival()
          look.arrive()
        }
      }

      // Start animation
      animationFrameRef.current = requestAnimationFrame(animate)
    },
    [cancelFlight, setCamera, setCameraTarget, setFlightState]
  )

  const flyToNode = useCallback(
    (nodeId: string, nodePosition?: Position3D) => {
      const { parseResult, envelopes, activeSkin, selectedNodeId } = useCanvasStore.getState()
      const view = planFlight({
        node: parseResult?.graph.nodes.find((node) => node.id === nodeId),
        position: nodePosition,
        envelopes,
        graph: parseResult?.graph,
        skin: activeSkin,
      })
      if (!view) return
      flyTo(view, nodeId, () => handleArrival(nodeId, view.position, selectedNodeId))
    },
    [flyTo, handleArrival]
  )

  const flyToView = useCallback(
    (view: CameraView) => {
      flyTo(view, null, () => {
        settleCamera(view.position)
        setFlightState(false, null)
        animationFrameRef.current = null
      })
    },
    [flyTo, settleCamera, setFlightState]
  )

  // Another codebase was opened during the flight: its city does not have the target. Going on
  // would end at a place that means nothing there, and select a node that does not exist.
  useEffect(
    () =>
      useCanvasStore.subscribe(({ parseResult, flightTargetNodeId }, previous) => {
        if (parseResult === previous.parseResult || !parseResult) return
        if (animationFrameRef.current === null || flightTargetNodeId === null) return
        if (!parseResult.graph.nodes.some((node) => node.id === flightTargetNodeId)) cancelFlight()
      }),
    [cancelFlight]
  )

  // ESC key listener to cancel flight
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && animationFrameRef.current !== null) {
        cancelFlight()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [cancelFlight])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current)
        useFlightLook.getState().clear()
      }
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current)
      }
    }
  }, [])

  return { flyToNode, flyToView, cancelFlight, isFlying }
}
