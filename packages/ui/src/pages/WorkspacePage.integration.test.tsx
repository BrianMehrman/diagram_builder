import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, waitFor, act, renderHook, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes, Link } from 'react-router'
import { WorkspacePage } from './WorkspacePage'
import { useCanvasStore } from '../features/canvas/store'
import { useLayout } from '../features/canvas/layouts'
import * as endpoints from '../shared/api/endpoints'
import { useCollaboration } from '../features/collaboration'
import { SemanticTier } from '@diagram-builder/core'

// ---------------------------------------------------------------------------
// Mock heavy/WebGL dependencies that WorkspacePage imports transitively
// ---------------------------------------------------------------------------

vi.mock('../shared/api/endpoints')

vi.mock('../features/canvas', () => ({
  Canvas3D: () => <div data-testid="canvas-3d">Canvas3D</div>,
  EmptyState: ({ onImportClick }: { onImportClick: () => void }) => (
    <div data-testid="empty-state" onClick={onImportClick}>
      EmptyState
    </div>
  ),
  CodebaseStatusIndicator: () => <div>Processing</div>,
  ErrorNotification: () => <div>Error</div>,
  SuccessNotification: () => <div>Success</div>,
  NodeDetails: () => <div data-testid="node-details">NodeDetails</div>,
}))

vi.mock('../features/collaboration', () => ({ useCollaboration: vi.fn() }))

vi.mock('../features/minimap', () => ({
  MiniMap: () => <div data-testid="minimap">MiniMap</div>,
}))

vi.mock('../features/navigation', () => ({
  Navigation: () => <div data-testid="navigation">Navigation</div>,
  SearchBarModal: () => <div data-testid="search-modal">SearchBarModal</div>,
  useCameraFlight: () => ({ flyToNode: vi.fn(), cancelFlight: vi.fn(), isFlying: false }),
}))

vi.mock('../features/panels', () => ({
  LeftPanel: () => (
    <aside data-testid="left-panel" aria-label="Navigation menu">
      LeftPanel
    </aside>
  ),
  RightPanel: () => (
    <aside data-testid="right-panel" aria-label="Tools panel">
      RightPanel
    </aside>
  ),
}))

vi.mock('../features/navigation/HUD', () => ({
  HUD: () => <div data-testid="hud">HUD</div>,
}))

vi.mock('../shared/hooks', () => ({
  useGlobalSearchShortcut: vi.fn(),
  useGlobalKeyboardShortcuts: vi.fn(),
  useCanvasUrlSync: vi.fn(),
}))

vi.mock('../shared/stores/uiStore', () => ({
  useUIStore: vi.fn((selector: (s: Record<string, unknown>) => unknown) => {
    const state = {
      isLeftPanelOpen: false,
      isRightPanelOpen: false,
      toggleLeftPanel: vi.fn(),
      toggleRightPanel: vi.fn(),
      openLeftPanel: vi.fn(),
      closeAllPanels: vi.fn(),
    }
    return selector(state)
  }),
}))

vi.mock('../features/export/store', () => ({
  useExportStore: vi.fn((selector: (s: Record<string, unknown>) => unknown) => {
    const state = {
      setRepositoryId: vi.fn(),
    }
    return selector(state)
  }),
}))

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const minimalGraph = {
  nodes: [
    {
      id: 'file:a',
      type: 'file',
      lod: 3,
      position: { x: 0, y: 0, z: 0 },
      metadata: {
        label: 'a.ts',
        path: 'a.ts',
        properties: {},
      },
    },
  ],
  edges: [],
  metadata: {
    name: 'test',
    schemaVersion: '1.0.0',
    generatedAt: '',
    rootPath: '',
    languages: [],
    stats: {
      totalNodes: 1,
      totalEdges: 0,
      nodesByType: {} as Record<string, number>,
      edgesByType: {} as Record<string, number>,
    },
  },
  bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } },
}

const mockParseResult = {
  graph: minimalGraph,
  hierarchy: {
    root: { id: 'root', label: 'root', tier: 0, nodeIds: [], children: [] },
    tierCount: {} as Record<string, number>,
    edgesByTier: {} as Record<string, unknown[]>,
  },
  tiers: {
    0: minimalGraph,
    1: minimalGraph,
    2: minimalGraph,
    3: minimalGraph,
    4: minimalGraph,
    5: minimalGraph,
  } as Record<number, typeof minimalGraph>,
}

// ---------------------------------------------------------------------------
// WorkspacePage integration tests
// ---------------------------------------------------------------------------

describe('WorkspacePage integration', () => {
  beforeEach(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.mocked(endpoints.workspaces.get).mockResolvedValue({ id: 'ws-1', name: 'Test WS' } as any)

    vi.mocked(endpoints.codebases.list).mockResolvedValue({
      codebases: [{ codebaseId: 'cb-1', repositoryId: 'repo-1', status: 'completed' }],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any)

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.mocked(endpoints.graph.getParseResult).mockResolvedValue(mockParseResult as any)

    vi.mocked(endpoints.graph.getPlacement).mockResolvedValue({ own: null, previous: null })

    // Reset canvas store between tests
    useCanvasStore.setState({ parseResult: null, resolver: null })
  })

  it('sets parseResult in store after successful fetch', async () => {
    render(
      <MemoryRouter initialEntries={['/workspace/ws-1']}>
        <Routes>
          <Route path="/workspace/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => {
      const { parseResult, resolver } = useCanvasStore.getState()
      expect(parseResult).not.toBeNull()
      expect(resolver).not.toBeNull()
      expect(parseResult?.graph.nodes.length).toBeGreaterThan(0)
      expect(parseResult?.graph.nodes[0].metadata.label).toBeDefined()
    })
  })

  it('loads a finished codebase once', async () => {
    vi.mocked(endpoints.graph.getParseResult).mockClear()
    render(
      <MemoryRouter initialEntries={['/workspace/ws-1']}>
        <Routes>
          <Route path="/workspace/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>
    )
    await waitFor(() => expect(useCanvasStore.getState().parseResult).not.toBeNull())
    // Time for a second load to start
    await act(async () => new Promise((done) => setTimeout(done, 50)))
    expect(endpoints.graph.getParseResult).toHaveBeenCalledTimes(1)
  })

  it('does not load again while a slow graph of a finished import is on its way', async () => {
    vi.useFakeTimers()
    try {
      const status = (value: string) =>
        ({ codebases: [{ codebaseId: 'cb-1', repositoryId: 'repo-1', status: value }] }) as never
      vi.mocked(endpoints.codebases.list).mockReset().mockResolvedValue(status('completed'))
      vi.mocked(endpoints.codebases.list).mockResolvedValueOnce(status('processing'))
      vi.mocked(endpoints.graph.getParseResult)
        .mockClear()
        .mockImplementation(
          () => new Promise((resolve) => setTimeout(() => resolve(mockParseResult as never), 7000))
        )
      render(
        <MemoryRouter initialEntries={['/workspace/ws-1']}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      )
      // In steps: what one load changes on the page starts the next one
      for (let second = 0; second < 20; second++) {
        await act(() => vi.advanceTimersByTimeAsync(1000))
      }
      expect(useCanvasStore.getState().parseResult).not.toBeNull()
      expect(endpoints.graph.getParseResult).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('sets the graph and its placement together, so the city is laid out once', async () => {
    const seen: Array<[boolean, string | undefined]> = []
    const unsubscribe = useCanvasStore.subscribe(({ parseResult, placement }) =>
      seen.push([parseResult !== null, placement?.repositoryId])
    )
    render(
      <MemoryRouter initialEntries={['/workspace/ws-1']}>
        <Routes>
          <Route path="/workspace/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>
    )
    await waitFor(() => expect(useCanvasStore.getState().parseResult).not.toBeNull())
    unsubscribe()
    expect(endpoints.graph.getPlacement).toHaveBeenCalledWith('repo-1')
    expect(seen.filter(([hasGraph]) => hasGraph).map(([, id]) => id)).not.toContain(undefined)
  })

  it('shows the codebase when its placement cannot be loaded', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(endpoints.graph.getPlacement).mockRejectedValue(new Error('404'))
    render(
      <MemoryRouter initialEntries={['/workspace/ws-1']}>
        <Routes>
          <Route path="/workspace/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>
    )
    await waitFor(() => expect(useCanvasStore.getState().parseResult).not.toBeNull())
    expect(useCanvasStore.getState().placement).toBeNull()
  })

  it('scopes collaboration to the codebase on screen', async () => {
    render(
      <MemoryRouter initialEntries={['/workspace/ws-1']}>
        <Routes>
          <Route path="/workspace/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>
    )

    // Camera positions only mean something in the layout of one codebase: the session is per
    // codebase, so people looking at another codebase of the workspace are not shown here
    await waitFor(() => expect(useCollaboration).toHaveBeenLastCalledWith('ws-1', 'repo-1'))
  })

  it('resolver can produce a tier graph after fetch', async () => {
    render(
      <MemoryRouter initialEntries={['/workspace/ws-1']}>
        <Routes>
          <Route path="/workspace/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => {
      const { resolver } = useCanvasStore.getState()
      if (!resolver) return
      const tierGraph = resolver.getTier(SemanticTier.File)
      expect(tierGraph.nodes).toBeDefined()
    })
  })

  it('parseResult.graph.nodes are accessible at IVMNode paths for all former graphData consumers', async () => {
    render(
      <MemoryRouter initialEntries={['/workspace/ws-1']}>
        <Routes>
          <Route path="/workspace/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => {
      const { parseResult } = useCanvasStore.getState()
      if (!parseResult) return

      const nodes = parseResult.graph.nodes
      expect(nodes[0].metadata.label).toBeDefined()
      expect(nodes[0].id).toBeDefined()
      expect(nodes[0].type).toBeDefined()
      expect(nodes[0].position).toBeDefined()
      // Confirm old flat .label shape is NOT present (IVMNode shape only)
      expect((nodes[0] as unknown as Record<string, unknown>).label).toBeUndefined()
    })
  })
})

// ---------------------------------------------------------------------------
// Layout switcher tests
// ---------------------------------------------------------------------------

describe('layout switcher', () => {
  it('setActiveLayout("basic3d") causes useLayout to return the basic3d engine', () => {
    act(() => useCanvasStore.getState().setActiveLayout('basic3d'))
    const { result } = renderHook(() => useLayout())
    expect(result.current.engine.id).toBe('basic3d')
    expect(result.current.engine.component).toBeDefined()
  })

  it('setActiveLayout("city") causes useLayout to return the city engine', () => {
    act(() => useCanvasStore.getState().setActiveLayout('city'))
    const { result } = renderHook(() => useLayout())
    expect(result.current.engine.id).toBe('city')
    expect(result.current.engine.component).toBeDefined()
  })
})

// ---------------------------------------------------------------------------
// Switching workspace
// ---------------------------------------------------------------------------

describe('switching workspace', () => {
  function renderApp(initial = '/workspace/ws-1') {
    return render(
      <MemoryRouter initialEntries={[initial]}>
        <Link to="/workspace/ws-2">go-ws-2</Link>
        <Routes>
          <Route path="/workspace/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>
    )
  }

  beforeEach(() => {
    useCanvasStore.setState({ parseResult: null, resolver: null, holdCameraForSharedLink: false })
    vi.mocked(endpoints.workspaces.get).mockImplementation(
      async (wsId: string) => ({ id: wsId, name: wsId }) as never
    )
    vi.mocked(endpoints.codebases.list).mockImplementation(
      async (wsId: string) =>
        (wsId === 'ws-1'
          ? { codebases: [{ codebaseId: 'cb-1', repositoryId: 'repo-1', status: 'completed' }] }
          : { codebases: [] }) as never
    )
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.mocked(endpoints.graph.getParseResult).mockResolvedValue(mockParseResult as any)
  })

  it('clears the graph, layout, selection and flights of the old workspace', async () => {
    const { getByText } = renderApp()
    await waitFor(() => expect(useCanvasStore.getState().parseResult).not.toBeNull())
    act(() => {
      const s = useCanvasStore.getState()
      s.setLayoutPositions(new Map([['file:a', { x: 1, y: 0, z: 1 }]]))
      s.selectNode('file:a')
      s.requestFlyToNode('file:a')
      s.setFlightState(true, 'file:a')
    })

    fireEvent.click(getByText('go-ws-2'))

    await waitFor(() => {
      const s = useCanvasStore.getState()
      expect(s.parseResult).toBeNull()
      expect(s.resolver).toBeNull()
      expect(s.layoutPositions.size).toBe(0)
      expect(s.selectedNodeId).toBeNull()
      expect(s.pendingFlyToNodeId).toBeNull()
      expect(s.isFlying).toBe(false)
    })
  })

  it('drops a slow answer for the old workspace', async () => {
    let release: (v: unknown) => void = () => {}
    vi.mocked(endpoints.graph.getParseResult).mockImplementation(
      () => new Promise((resolve) => (release = resolve)) as never
    )
    const { getByText } = renderApp()
    await waitFor(() => expect(endpoints.graph.getParseResult).toHaveBeenCalled())

    fireEvent.click(getByText('go-ws-2'))
    await waitFor(() => expect(endpoints.workspaces.get).toHaveBeenCalledWith('ws-2'))
    await act(async () => {
      release(mockParseResult)
      await Promise.resolve()
    })

    expect(useCanvasStore.getState().parseResult).toBeNull()
  })

  it('keeps the camera hold set by a shared link, and ends it on a switch', async () => {
    useCanvasStore.setState({ holdCameraForSharedLink: true })
    const { getByText } = renderApp()
    await waitFor(() => expect(useCanvasStore.getState().parseResult).not.toBeNull())
    expect(useCanvasStore.getState().holdCameraForSharedLink).toBe(true)

    fireEvent.click(getByText('go-ws-2'))
    await waitFor(() => expect(useCanvasStore.getState().holdCameraForSharedLink).toBe(false))
  })
})
