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
  NodeDetails,
} from '../features/canvas'
import { useCanvasStore } from '../features/canvas/store'
import { MiniMap } from '../features/minimap'
import { Navigation, SearchBarModal, useCameraFlight } from '../features/navigation'
import { LeftPanel, RightPanel } from '../features/panels'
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
  const [miniMapCollapsed, setMiniMapCollapsed] = useState(false)

  // Track if we've loaded parse result for completed status
  const loadedForCompletedRef = useRef(false)

  // Track if camera should fly to root after import completes
  const [pendingCameraFlight, setPendingCameraFlight] = useState(false)

  // Global search shortcut (⌘K / Ctrl+K)
  useGlobalSearchShortcut()

  // Sync camera position and active layout to/from URL
  useCanvasUrlSync()

  // Open a shared viewpoint link; after the URL sync, so the shared camera wins
  useSharedViewpointLink()

  // Camera flight animation for search results
  const { flyToNode, cancelFlight } = useCameraFlight()

  // Live collaboration: connects only while the user is in a session. A session is per codebase:
  // camera positions only mean something in the layout of the codebase they were taken in.
  useCollaboration(workspace?.id ?? null, selectedRepositoryId ?? undefined)

  // Global keyboard shortcuts (ESC, Home, C, ?, Ctrl+Shift+S)
  useGlobalKeyboardShortcuts({
    nodes: parseResult?.graph.nodes ?? [],
    onFlyToNode: flyToNode,
  })

  // Handle node selection from search modal
  const handleSearchNodeSelect = useCallback(
    (nodeId: string, position?: Position3D) => {
      // Prefer layout positions (from CityView/BuildingView), fall back to graph node position
      const layoutPos = useCanvasStore.getState().layoutPositions.get(nodeId)
      const targetPos = layoutPos ?? position
      if (targetPos) {
        flyToNode(nodeId, targetPos)
      }
    },
    [flyToNode]
  )

  // Watch for pending fly-to requests from building double-clicks
  const pendingFlyToNodeId = useCanvasStore((s) => s.pendingFlyToNodeId)
  const requestFlyToNode = useCanvasStore((s) => s.requestFlyToNode)

  useEffect(() => {
    if (!pendingFlyToNodeId) return
    const layoutPos = useCanvasStore.getState().layoutPositions.get(pendingFlyToNodeId)
    if (layoutPos) {
      flyToNode(pendingFlyToNodeId, layoutPos)
    }
    requestFlyToNode(null)
  }, [pendingFlyToNodeId, flyToNode, requestFlyToNode])

  // Handle import completion - trigger camera flight after graph loads
  const handleImportComplete = useCallback((_repositoryId: string) => {
    // Set flag to trigger camera flight when graph data becomes available
    setPendingCameraFlight(true)
  }, [])

  // Effect: Trigger camera flight to root node after import completes
  useEffect(() => {
    if (pendingCameraFlight && parseResult?.graph.nodes && parseResult.graph.nodes.length > 0) {
      // Find the root node - use the first file node as the entry point
      // Files are the top-level containers in the graph structure
      const rootNode =
        parseResult.graph.nodes.find((node) => node.type === 'file') || parseResult.graph.nodes[0]

      if (rootNode) {
        // Prefer layout positions (from CityView), fall back to graph node position
        const layoutPos = useCanvasStore.getState().layoutPositions.get(rootNode.id)
        const position: Position3D = layoutPos ?? rootNode.position ?? { x: 0, y: 0, z: 0 }

        // Trigger camera flight
        flyToNode(rootNode.id, position)
      }

      // Clear the flag
      setPendingCameraFlight(false)
    }
  }, [pendingCameraFlight, parseResult, flyToNode])

  // Everything that arrives belongs to the workspace it was asked for. Each change of workspace
  // (or leaving the page) starts a new generation, and answers of an older one are dropped.
  const generationRef = useRef(0)
  const lastIdRef = useRef<string | null>(null)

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
      setPendingCameraFlight(false)
      loadedForCompletedRef.current = false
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

    // If status just became 'completed' and we haven't loaded yet, load parse result
    if (processingStatus === 'completed' && !loadedForCompletedRef.current) {
      loadedForCompletedRef.current = true
      void loadParseResult(id)
      return
    }

    // Reset the ref if status goes back to pending/processing
    if (processingStatus && processingStatus !== 'completed' && processingStatus !== 'failed') {
      loadedForCompletedRef.current = false
    }

    // Stop polling if status is null, completed, or failed
    if (!processingStatus || processingStatus === 'completed' || processingStatus === 'failed') {
      return
    }

    // Poll every 2 seconds while processing
    const pollInterval = setInterval(() => {
      void loadParseResult(id)
    }, 2000)

    return () => {
      clearInterval(pollInterval)
    }
  }, [id, processingStatus]) // Intentionally excluding loadParseResult to prevent loops

  const loadWorkspace = async (workspaceId: string, generation = generationRef.current) => {
    try {
      setLoading(true)
      const data = await workspaces.get(workspaceId)
      if (generation !== generationRef.current) return
      setWorkspace(data)

      // Load parse result from codebases
      await loadParseResult(workspaceId, undefined, generation)
    } catch (err) {
      if (generation !== generationRef.current) return
      setError('Failed to load workspace')
      console.error(err)
    } finally {
      if (generation === generationRef.current) setLoading(false)
    }
  }

  const handleCodebaseSelected = async (codebaseId: string) => {
    if (workspace?.id) {
      await loadParseResult(workspace.id, codebaseId)
    }
  }

  const loadParseResult = useCallback(
    async (workspaceId: string, codebaseId?: string, generation = generationRef.current) => {
      const stale = () => generation !== generationRef.current
      try {
        // Get codebases for this workspace
        const codebasesList = await codebases.list(workspaceId)
        if (stale()) return

        // Trigger CodebaseList refresh
        setListRefreshTrigger((prev) => prev + 1)

        // Find the codebase to load
        let completedCodebase
        if (codebaseId) {
          // Load specific codebase if ID provided
          completedCodebase = codebasesList.codebases?.find(
            (cb) => cb.codebaseId === codebaseId && cb.status === 'completed' && cb.repositoryId
          )
        } else {
          // Find the first completed codebase with a repository
          completedCodebase = codebasesList.codebases?.find(
            (cb) => cb.status === 'completed' && cb.repositoryId
          )
        }

        if (completedCodebase) {
          // Update selected codebase ID
          setSelectedCodebaseId(completedCodebase.codebaseId)
          setSelectedRepositoryId(completedCodebase.repositoryId ?? null)
        }

        if (completedCodebase?.repositoryId) {
          // Fetch the parse result for this repository
          const result = await graph.getParseResult(completedCodebase.repositoryId)
          if (stale()) return
          setParseResult(result)
          setExportRepositoryId(completedCodebase.repositoryId)
          setProcessingStatus('completed')
          setImportError(null)
          // Show success notification
          setShowSuccess(true)
        } else {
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
            void loadWorkspace(workspace.id)
          }}
          onImportComplete={handleImportComplete}
        />

        {/* Right Side Panel */}
        <RightPanel />

        {/* HUD (Top Left) */}
        <HUD nodes={parseResult?.graph.nodes ?? []} className="z-20" />

        {/* Node Details Panel (Top Right) */}
        <NodeDetails nodes={parseResult?.graph.nodes ?? []} className="z-20" />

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

        {/* Collapsible MiniMap (Bottom Right) */}
        <div className="absolute bottom-4 right-4 z-20">
          <div className="bg-white rounded-lg shadow-xl overflow-hidden">
            <button
              onClick={() => setMiniMapCollapsed(!miniMapCollapsed)}
              className="w-full px-3 py-2 flex items-center justify-between bg-gray-100 hover:bg-gray-200 transition-colors border-b border-gray-200 min-h-[44px]"
              aria-label={miniMapCollapsed ? 'Expand minimap' : 'Collapse minimap'}
              aria-expanded={!miniMapCollapsed}
            >
              <span className="text-xs font-semibold text-gray-900">MiniMap</span>
              <svg
                className={`w-4 h-4 transition-transform ${miniMapCollapsed ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19 9l-7 7-7-7"
                />
              </svg>
            </button>
            {!miniMapCollapsed && (
              <div className="w-64 h-64">
                <MiniMap nodes={parseResult?.graph.nodes ?? []} />
              </div>
            )}
          </div>
        </div>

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
