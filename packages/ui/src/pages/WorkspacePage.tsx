/**
 * Workspace Page
 *
 * 3D visualization canvas for a workspace
 */

import { useEffect, useState, useCallback, useRef } from 'react'
import { useParams } from 'react-router'
import {
  Canvas3D,
  EmptyState,
  CodebaseStatusIndicator,
  ErrorNotification,
  SuccessNotification,
} from '../features/canvas'
import { SkinToggle } from '../features/canvas/components/SkinToggle'
import { useCanvasStore } from '../features/canvas/store'
import { useEdgeFilterStore } from '../features/canvas/edgeFilterStore'
import { loadPlacement } from '../features/canvas/layouts/city/placementSync'
import { Navigation, SearchBarModal, useCameraFlight } from '../features/navigation'
import { usePendingFlyTo } from '../features/navigation/usePendingFlyTo'
import { LeftPanel, RightPanel } from '../features/panels'
import { RightColumn } from '../features/panels/RightColumn'
import { useCollaboration } from '../features/collaboration'
import { HUD } from '../features/navigation/HUD'
import {
  useGlobalSearchShortcut,
  useGlobalKeyboardShortcuts,
  useCanvasUrlSync,
} from '../shared/hooks'
import { useSharedViewpointLink } from '../features/viewpoints'
import { useUIStore } from '../shared/stores/uiStore'
import { useExportStore } from '../features/export/store'
import { workspaces, codebases, graph } from '../shared/api/endpoints'
import type { Workspace, Position3D } from '../shared/types'

export function WorkspacePage() {
  const { id } = useParams<{ id: string }>()
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [processingStatus, setProcessingStatus] = useState<
    'pending' | 'processing' | 'completed' | 'failed' | null
  >(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [showSuccess, setShowSuccess] = useState(false)
  const [selectedCodebaseId, setSelectedCodebaseId] = useState<string | null>(null)
  const [selectedRepositoryId, setSelectedRepositoryId] = useState<string | null>(null)
  const [listRefreshTrigger, setListRefreshTrigger] = useState(0)

  // ParseResult state (from canvas store)
  const setParseResult = useCanvasStore((s) => s.setParseResult)
  const parseResult = useCanvasStore((s) => s.parseResult)

  // Sync active repository to export store
  const setExportRepositoryId = useExportStore((state) => state.setRepositoryId)

  // Panel states (from global UI store for ESC handling)
  const leftPanelOpen = useUIStore((state) => state.isLeftPanelOpen)
  const rightPanelOpen = useUIStore((state) => state.isRightPanelOpen)
  const toggleLeftPanel = useUIStore((state) => state.toggleLeftPanel)
  const toggleRightPanel = useUIStore((state) => state.toggleRightPanel)
  const openLeftPanel = useUIStore((state) => state.openLeftPanel)

  // Global search shortcut (⌘K / Ctrl+K)
  useGlobalSearchShortcut()

  // Sync camera position and active layout to/from URL
  useCanvasUrlSync()

  // Open a shared viewpoint link; after the URL sync, so the shared camera wins
  useSharedViewpointLink()

  // Camera flight animation for search results
  const { flyToNode, flyToView, cancelFlight } = useCameraFlight()

  // Live collaboration: connects only while the user is in a session. A session is per codebase:
  // camera positions only mean something in the layout of the codebase they were taken in.
  useCollaboration(workspace?.id ?? null, selectedRepositoryId ?? undefined)

  // Global keyboard shortcuts (ESC, Home, C, X, U, S, ?, Ctrl+Shift+S)
  useGlobalKeyboardShortcuts({
    nodes: parseResult?.graph.nodes ?? [],
    onFlyToView: flyToView,
  })

  // Handle node selection from search modal
  const handleSearchNodeSelect = useCallback(
    (nodeId: string, position?: Position3D) => {
      // Prefer layout positions (from CityView), fall back to graph node position
      const layoutPos = useCanvasStore.getState().layoutPositions.get(nodeId)
      // A method may have neither: the flight then goes inside the class that holds it
      flyToNode(nodeId, layoutPos ?? position)
    },
    [flyToNode]
  )

  // A double-click on a building, a room or a cluster asks for a flight
  usePendingFlyTo(flyToNode)

  // Everything that arrives belongs to the workspace it was asked for. Each change of workspace
  // (or leaving the page) starts a new generation, and answers of an older one are dropped.
  const generationRef = useRef(0)
  const lastIdRef = useRef<string | null>(null)
  // Clicks and finished imports raise `clickRef`. A load takes its number when it starts and is dropped after any
  // await when a later click exists, whoever answers last. `chosenRef` is the codebase of the latest
  // click; `shownRef` is the one on screen (a failed click goes back to it).
  const clickRef = useRef(0)
  const chosenRef = useRef<string | null>(null)
  const shownRef = useRef<string | null>(null)

  useEffect(() => {
    if (!id) return
    const switching = lastIdRef.current !== null && lastIdRef.current !== id
    lastIdRef.current = id

    if (switching) {
      cancelFlight()
      setWorkspace(null)
      setError(null)
      setProcessingStatus(null)
      setImportError(null)
      setShowSuccess(false)
      setSelectedCodebaseId(null)
      setSelectedRepositoryId(null)
      chosenRef.current = null
      shownRef.current = null
      useEdgeFilterStore.getState().setPath('')
      // The hold belongs to the link's own page; a switch ends it
      useCanvasStore.getState().setHoldCameraForSharedLink(false)
    }

    void loadWorkspace(id, generationRef.current)
    return () => {
      generationRef.current += 1
      useCanvasStore.getState().clearWorkspaceData()
    }
  }, [id])

  // Polling effect: automatically refresh when processing
  useEffect(() => {
    if (!id) return

    // Stop polling if status is null, completed, or failed. The load that found the import
    // completed has loaded its graph too.
    if (!processingStatus || processingStatus === 'completed' || processingStatus === 'failed') {
      return
    }

    // Poll every 2 seconds while processing. The graph of a finished import can take longer than
    // that: the next poll waits for it, as a second load would only repeat it.
    let isLoading = false
    const pollInterval = setInterval(() => {
      if (isLoading) return
      isLoading = true
      void loadParseResult(id).finally(() => {
        isLoading = false
      })
    }, 2000)

    return () => {
      clearInterval(pollInterval)
    }
  }, [id, processingStatus]) // Intentionally excluding loadParseResult to prevent loops

  const loadWorkspace = async (
    workspaceId: string,
    generation = generationRef.current,
    click = clickRef.current
  ) => {
    try {
      setLoading(true)
      const data = await workspaces.get(workspaceId)
      if (generation !== generationRef.current) return
      setWorkspace(data)

      // Load parse result from codebases
      await loadParseResult(workspaceId, undefined, generation, click)
    } catch (err) {
      if (generation !== generationRef.current) return
      setError('Failed to load workspace')
      console.error(err)
    } finally {
      if (generation === generationRef.current) setLoading(false)
    }
  }

  const handleCodebaseSelected = async (codebaseId: string) => {
    if (!workspace?.id) return
    const click = ++clickRef.current
    chosenRef.current = codebaseId
    await loadParseResult(workspace.id, codebaseId, generationRef.current, click)
  }

  const loadParseResult = useCallback(
    async (
      workspaceId: string,
      codebaseId?: string,
      generation = generationRef.current,
      click = clickRef.current
    ) => {
      const stale = () => generation !== generationRef.current || click !== clickRef.current
      // A click that does not end in a city leaves the page, and the choice, as they were
      const giveUpClick = () => {
        if (codebaseId && click === clickRef.current) chosenRef.current = shownRef.current
      }
      try {
        // Get codebases for this workspace
        const codebasesList = await codebases.list(workspaceId)
        if (stale()) return

        // Trigger CodebaseList refresh
        setListRefreshTrigger((prev) => prev + 1)

        // A load with no codebase keeps the user's choice while it is still completed
        const wanted = codebaseId ?? chosenRef.current
        const isCompleted = (cb: (typeof codebasesList.codebases)[number]) =>
          cb.status === 'completed' && cb.repositoryId
        const completedCodebase =
          (wanted &&
            codebasesList.codebases?.find((cb) => cb.codebaseId === wanted && isCompleted(cb))) ||
          (codebaseId ? undefined : codebasesList.codebases?.find(isCompleted))

        if (completedCodebase?.repositoryId) {
          // Fetch the parse result for this repository
          const [result, placement] = await Promise.all([
            graph.getParseResult(completedCodebase.repositoryId),
            loadPlacement(completedCodebase.repositoryId),
          ])
          if (stale()) return
          // The list, the export and the city name the same codebase, from the winner only
          shownRef.current = completedCodebase.codebaseId
          useEdgeFilterStore.getState().showCodebase(completedCodebase.codebaseId)
          setSelectedCodebaseId(completedCodebase.codebaseId)
          setSelectedRepositoryId(completedCodebase.repositoryId)
          setParseResult(result, placement)
          setExportRepositoryId(completedCodebase.repositoryId)
          setProcessingStatus('completed')
          setImportError(null)
          // Show success notification
          setShowSuccess(true)
        } else {
          giveUpClick()
          // Check for failed codebases
          const failedCodebase = codebasesList.codebases?.find((cb) => cb.status === 'failed')

          if (failedCodebase) {
            setProcessingStatus('failed')
            setImportError(failedCodebase.error || 'Failed to import codebase')
          } else {
            // Check if there's a processing codebase
            const processingCodebase = codebasesList.codebases?.find(
              (cb) => cb.status === 'pending' || cb.status === 'processing'
            )

            if (processingCodebase) {
              // Update status indicator - polling will happen via useEffect
              setProcessingStatus(processingCodebase.status)
              setImportError(null)
            } else {
              // No codebases at all
              setProcessingStatus(null)
              setImportError(null)
            }
          }
        }
      } catch (err) {
        if (stale()) return
        giveUpClick()
        console.error('Failed to load graph data:', err)
        // Don't set error state - just log it (workspace can load without graph)
      }
    },
    []
  ) // Empty dependencies - function is stable

  if (loading) {
    return (
      <div
        className="h-screen flex items-center justify-center bg-gray-900"
        role="status"
        aria-label="Loading workspace"
      >
        <div className="text-center">
          <div
            className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-white"
            aria-hidden="true"
          ></div>
          <p className="mt-4 text-white">Loading workspace...</p>
        </div>
      </div>
    )
  }

  if (error || !workspace) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-900" role="alert">
        <div className="text-center">
          <p className="text-red-400">{error || 'Workspace not found'}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="h-screen flex flex-col bg-gray-900">
      {/* Compact Top Bar */}
      <header
        className="bg-gray-800 border-b border-gray-700 px-3 py-2 flex items-center justify-between"
        data-testid="workspace-header"
        role="banner"
      >
        <div className="flex items-center gap-3">
          {/* Left Panel Toggle */}
          <button
            onClick={toggleLeftPanel}
            className="p-2 hover:bg-gray-700 rounded transition-colors text-gray-300 min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label={leftPanelOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={leftPanelOpen}
            data-testid="toggle-left-panel"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          </button>

          <h1
            className="text-sm font-semibold text-white truncate max-w-xs"
            data-testid="workspace-name"
          >
            {workspace.name}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <SkinToggle />

          {/* Right Panel Toggle */}
          <button
            onClick={toggleRightPanel}
            className="p-2 hover:bg-gray-700 rounded transition-colors text-gray-300 min-w-[44px] min-h-[44px] flex items-center justify-center"
            aria-label={rightPanelOpen ? 'Close tools' : 'Open tools'}
            aria-expanded={rightPanelOpen}
            data-testid="toggle-right-panel"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"
              />
            </svg>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="flex-1 relative overflow-hidden" role="main">
        {/* 3D Canvas or Empty State */}
        {parseResult ? <Canvas3D /> : <EmptyState onImportClick={openLeftPanel} />}

        {/* Status/Notification Region */}
        <div role="status" aria-live="polite" aria-atomic="true">
          {/* Processing Status Indicator — show while pending/processing */}
          {processingStatus &&
            processingStatus !== 'completed' &&
            processingStatus !== 'failed' && <CodebaseStatusIndicator status={processingStatus} />}
        </div>

        {/* Error Notification */}
        {importError && (
          <ErrorNotification
            message={importError}
            onRetry={() => {
              void loadWorkspace(workspace?.id || '')
            }}
            onDismiss={() => setImportError(null)}
          />
        )}

        {/* Success Notification */}
        {showSuccess && parseResult && (
          <SuccessNotification
            message={`Graph loaded with ${parseResult?.graph.nodes.length ?? 0} nodes`}
            onDismiss={() => setShowSuccess(false)}
          />
        )}

        {/* Left Side Panel */}
        <LeftPanel
          workspaceId={workspace.id}
          {...(selectedCodebaseId ? { selectedCodebaseId } : {})}
          onCodebaseSelected={(cbId) => {
            void handleCodebaseSelected(cbId)
          }}
          refreshTrigger={listRefreshTrigger}
          onImportSuccess={() => {
            // A finished import is a deliberate action, like a click: the newest codebase opens
            const click = ++clickRef.current
            chosenRef.current = null
            void loadWorkspace(workspace.id, generationRef.current, click)
          }}
        />

        {/* Right Side Panel */}
        <RightPanel />

        {/* HUD (Top Left) */}
        <HUD nodes={parseResult?.graph.nodes ?? []} className="z-20" />

        {/* Node details and minimap (right) */}
        <RightColumn nodes={parseResult?.graph.nodes ?? []} />

        {/* Navigation Panel (Top Center) */}
        <nav
          id="search"
          className="absolute top-4 left-1/2 -translate-x-1/2 z-20 max-w-md"
          aria-label="IVMGraph navigation"
        >
          <Navigation
            nodes={parseResult?.graph.nodes ?? []}
            onNodeSelect={handleSearchNodeSelect}
          />
        </nav>

        {/* Overlay backdrop for closing panels — pointer-events: none so canvas clicks pass through */}
        {(leftPanelOpen || rightPanelOpen) && (
          <div
            className="absolute inset-0 bg-black/30 z-20"
            style={{ pointerEvents: 'none' }}
            data-testid="panel-overlay"
          />
        )}
      </main>

      {/* Global Search Modal (⌘K) */}
      <SearchBarModal
        nodes={parseResult?.graph.nodes ?? []}
        onNodeSelect={handleSearchNodeSelect}
      />
    </div>
  )
}
