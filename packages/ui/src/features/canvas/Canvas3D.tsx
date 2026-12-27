/**
 * Canvas3D Component
 *
 * Main 3D visualization canvas using Three.js and React Three Fiber
 */

import React, { Suspense, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { withSpan } from '../../lib/telemetry'
import { OrbitControls, FlyControls, Grid, PerspectiveCamera } from '@react-three/drei'
import { useCanvasStore } from './store'
import { ViewModeRenderer } from './views'
import { TransitionOrchestrator } from './transitions'
import { FocusToggleButton } from './components/FocusToggleButton'
import { RadialOverlay } from './components/RadialOverlay'
import { useUIStore } from '../../shared/stores/uiStore'
import { CollaborationAvatars } from '../collaboration/CollaborationAvatars'
import './visualization/setup' // register built-in visualization styles

// Expose canvas store to window for E2E test access
declare global {
  interface Window {
    __canvasStore?: typeof useCanvasStore.getState
  }
}

interface Canvas3DProps {
  className?: string
}

/**
 * Camera controller
 * Syncs Three.js camera with Zustand store
 */
function CameraController() {
  const cameraPosX = useCanvasStore((s) => s.camera.position.x)
  const cameraPosY = useCanvasStore((s) => s.camera.position.y)
  const cameraPosZ = useCanvasStore((s) => s.camera.position.z)
  const cameraTargetX = useCanvasStore((s) => s.camera.target.x)
  const cameraTargetY = useCanvasStore((s) => s.camera.target.y)
  const cameraTargetZ = useCanvasStore((s) => s.camera.target.z)
  const setCamera = useCanvasStore((state) => state.setCamera)
  const setCameraTarget = useCanvasStore((state) => state.setCameraTarget)
  const setCameraPosition = useCanvasStore((state) => state.setCameraPosition)
  const controlMode = useCanvasStore((state) => state.controlMode)
  const layoutPositions = useCanvasStore((state) => state.layoutPositions)
  const parseResult = useCanvasStore((state) => state.parseResult)

  const heldForRef = React.useRef<{ graphKey: string; layout: string } | null>(null)

  // Auto-fit camera when layout positions are computed
  React.useEffect(() => {
    // Prefer layout positions (computed by CityView/BuildingView)
    const positions =
      layoutPositions.size > 0
        ? Array.from(layoutPositions.values())
        : (parseResult?.graph.nodes
            ?.filter((n) => n.position != null)
            .map((n) => n.position)
            .filter((p): p is NonNullable<typeof p> => p != null) ?? [])

    if (positions.length === 0) return

    // A shared viewpoint set the camera: skip the framing until the city layout is ready
    // (the first framing may come from the raw graph), then behave as usual
    // A graph is told apart by what it holds, not by object identity: the page loads the same
    // codebase again (for example when a poll finds it complete), which must not look new
    const graphKey = `${parseResult?.graph.nodes.length ?? 0}:${parseResult?.graph.nodes[0]?.id ?? ''}`

    // The hold lasts for this graph and layout: the layout may be computed more than once while
    // the city settles, and each of those must leave the shared camera alone. A different graph
    // or layout is a new view and is framed; so is anything after the user touches the canvas.
    const canvas = useCanvasStore.getState()
    if (canvas.holdCameraForSharedLink) {
      if (layoutPositions.size === 0) return
      const held = heldForRef.current
      if (!held) {
        heldForRef.current = { graphKey, layout: canvas.activeLayout }
        return
      }
      if (held.graphKey === graphKey && held.layout === canvas.activeLayout) return
      canvas.setHoldCameraForSharedLink(false)
    }
    heldForRef.current = null

    const xs = positions.map((p) => p.x)
    const ys = positions.map((p) => p.y)
    const zs = positions.map((p) => p.z)

    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    const minZ = Math.min(...zs)
    const maxZ = Math.max(...zs)

    // Calculate center of bounding box
    const centerX = (minX + maxX) / 2
    const centerY = (minY + maxY) / 2
    const centerZ = (minZ + maxZ) / 2

    // Calculate size of bounding box
    const sizeX = maxX - minX
    const sizeY = maxY - minY
    const sizeZ = maxZ - minZ

    // For radial layouts, use the diagonal of the XZ plane as the spread
    const xzSpread = Math.sqrt(sizeX * sizeX + sizeZ * sizeZ)
    const maxSize = Math.max(xzSpread, sizeY)

    // Position camera to see all nodes with padding
    const distance = Math.max(maxSize * 0.85, 10)

    // Set camera target to center of nodes
    setCameraTarget({ x: centerX, y: centerY, z: centerZ })

    // Set camera position above and angled for overview
    setCamera({
      position: {
        x: centerX,
        y: centerY + distance * 0.6,
        z: centerZ + distance * 0.5,
      },
      target: { x: centerX, y: centerY, z: centerZ },
    })
  }, [layoutPositions, parseResult, setCamera, setCameraTarget])

  // Sync FlyControls camera position to store each frame.
  // OrbitControls uses onChange for this; FlyControls has no equivalent event.
  // Only update when position has meaningfully changed to avoid unnecessary re-renders.
  useFrame(({ camera: threeCamera }) => {
    if (controlMode !== 'fly') return
    const current = useCanvasStore.getState().camera.position
    const x = threeCamera.position.x
    const y = threeCamera.position.y
    const z = threeCamera.position.z
    if (
      Math.abs(x - current.x) > 0.01 ||
      Math.abs(y - current.y) > 0.01 ||
      Math.abs(z - current.z) > 0.01
    ) {
      setCameraPosition({ x, y, z })
    }
  })

  return (
    <>
      <PerspectiveCamera
        makeDefault
        position={[cameraPosX, cameraPosY, cameraPosZ]}
        fov={75}
        near={0.1}
        far={10000}
      />
      {controlMode === 'orbit' ? (
        <OrbitControls
          target={[cameraTargetX, cameraTargetY, cameraTargetZ]}
          enableDamping
          dampingFactor={0.05}
          minDistance={0.1}
          maxDistance={5000}
          onChange={(e) => {
            if (e?.target?.object) {
              const cam = e.target.object
              setCameraPosition({ x: cam.position.x, y: cam.position.y, z: cam.position.z })
            }
          }}
        />
      ) : (
        <FlyControls movementSpeed={50} rollSpeed={0.3} dragToLook={true} autoForward={false} />
      )}
    </>
  )
}

/** Report draw calls once a second; they are what limits the frame rate */
function DrawCallReporter() {
  const setDrawCalls = useCanvasStore((state) => state.setDrawCalls)
  const lastReport = useRef(0)

  // Runs before the frame is drawn, so the counter still holds the previous frame
  useFrame(({ gl, clock }) => {
    if (clock.elapsedTime - lastReport.current < 1) return
    lastReport.current = clock.elapsedTime
    setDrawCalls(gl.info.render.calls)
  })
  return null
}

/** Grid under everything. The garden has a meadow instead. */
function GridHelper() {
  const isGarden = useCanvasStore(
    (s) => s.activeSkin === 'gardener' && s.activeLayout === 'city' && s.viewMode === 'city'
  )
  if (isGarden) return null
  return (
    <Grid
      args={[50, 50]}
      cellSize={1}
      cellThickness={0.5}
      cellColor="#6b7280"
      sectionSize={5}
      sectionThickness={1}
      sectionColor="#374151"
      fadeDistance={100}
      fadeStrength={1}
      infiniteGrid
    />
  )
}

/**
 * Scene content
 */
function Scene() {
  return (
    <>
      {/* Lighting */}
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 10, 5]} intensity={1} />
      <directionalLight position={[-10, -10, -5]} intensity={0.3} />

      <GridHelper />

      {/* View mode rendering (city/building/cell) */}
      <ViewModeRenderer />
      <TransitionOrchestrator />

      {/* Other people in the collaboration session */}
      <CollaborationAvatars />
    </>
  )
}

/**
 * Canvas3D component
 */
export function Canvas3D({ className = '' }: Canvas3DProps) {
  const toggleControlMode = useCanvasStore((state) => state.toggleControlMode)
  const closeAllPanels = useUIStore((state) => state.closeAllPanels)
  const parseResult = useCanvasStore((state) => state.parseResult)
  const activeLayout = useCanvasStore((state) => state.activeLayout)
  const renderSpanFired = useRef(false)
  // The user takes over the camera: a shared viewpoint stops being held
  const releaseSharedCamera = () => useCanvasStore.getState().setHoldCameraForSharedLink(false)

  // Expose store to window for E2E test access (DEV only)
  React.useEffect(() => {
    if (!import.meta.env.DEV) return
    window.__canvasStore = useCanvasStore.getState
    return () => {
      delete window.__canvasStore
    }
  }, [])

  // Keyboard shortcut to toggle control mode
  React.useEffect(() => {
    const handleKeyPress = (event: KeyboardEvent) => {
      // Toggle with 'C' key (ignore if typing in input fields)
      if (
        event.key === 'c' &&
        !['INPUT', 'TEXTAREA'].includes((event.target as HTMLElement).tagName)
      ) {
        event.preventDefault()
        toggleControlMode()
      }
    }

    window.addEventListener('keydown', handleKeyPress)
    return () => window.removeEventListener('keydown', handleKeyPress)
  }, [toggleControlMode])

  return (
    <div
      className={`w-full h-full relative ${className}`}
      onPointerDown={() => {
        closeAllPanels()
        releaseSharedCamera()
      }}
      onWheel={releaseSharedCamera}
    >
      {/* Hidden DOM indicator for E2E test detection of active layout */}
      <div
        data-testid="active-layout"
        data-value={activeLayout}
        style={{ display: 'none' }}
        aria-hidden="true"
      />
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{
          antialias: true,
          alpha: false,
        }}
        style={{ background: '#111827' }}
        onCreated={() => {
          if (renderSpanFired.current) return
          renderSpanFired.current = true
          withSpan(
            'ui.canvas.render',
            {
              view: activeLayout,
              node_count: parseResult?.graph.nodes.length ?? 0,
            },
            (span) => span.end()
          )
        }}
      >
        <CameraController />
        <DrawCallReporter />
        {/* Labels suspend while their font downloads; without this the whole page would */}
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
      </Canvas>
      <FocusToggleButton />
      {parseResult && <RadialOverlay graph={parseResult.graph} />}
    </div>
  )
}
