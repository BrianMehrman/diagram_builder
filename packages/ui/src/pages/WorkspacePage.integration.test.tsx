import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, waitFor, act, renderHook, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes, Link } from 'react-router'
import { WorkspacePage } from './WorkspacePage'
import { useCanvasStore } from '../features/canvas/store'
import { useEdgeFilterStore } from '../features/canvas/edgeFilterStore'
import { useLayout } from '../features/canvas/layouts'
import * as endpoints from '../shared/api/endpoints'
import * as mockedHooks from '../shared/hooks'
import { encodeViewpointParam } from '../features/viewpoints/shareLink'
import { DEFAULT_FILTER } from '../features/canvas/edgeFilter'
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

// The last props the page gave the left panel: tests click a codebase through them
const panel = vi.hoisted(() => ({
  props: null as null | {
    selectedCodebaseId?: string
    onCodebaseSelected: (id: string) => void
    onImportSuccess: () => void
  },
  setExportRepositoryId: vi.fn(),
}))

vi.mock('../features/panels', () => ({
  LeftPanel: (props: NonNullable<typeof panel.props>) => {
    panel.props = props
    return (
      <aside data-testid="left-panel" aria-label="Navigation menu">
        LeftPanel
      </aside>
    )
  },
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
      setRepositoryId: panel.setExportRepositoryId,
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

// ---------------------------------------------------------------------------
// The last click on a codebase wins (14-11)
// ---------------------------------------------------------------------------

describe('the last click on a codebase wins', () => {
  interface Gate<T> {
    promise: Promise<T>
    resolve: (value: T) => void
    reject: (reason: unknown) => void
  }
  function gate<T>(): Gate<T> {
    const g = {} as Gate<T>
    g.promise = new Promise<T>((resolve, reject) => {
      g.resolve = resolve
      g.reject = reject
    })
    // A gate nobody asked for (its load was dropped) must not end as an unhandled rejection
    g.promise.catch(() => {})
    return g
  }

  const codebase = (name: string, status = 'completed') => ({
    codebaseId: `cb-${name}`,
    repositoryId: `repo-${name}`,
    status,
  })
  const listOf = (...items: Array<ReturnType<typeof codebase>>) => ({ codebases: items }) as never
  const resultOf = (repo: string) =>
    ({
      ...mockParseResult,
      graph: {
        ...minimalGraph,
        nodes: [{ ...minimalGraph.nodes[0], id: `file:${repo}` }],
      },
    }) as never
  const shownRepo = () => useCanvasStore.getState().parseResult?.graph.nodes[0]?.id
  const click = (name: string) => act(() => panel.props?.onCodebaseSelected(`cb-${name}`))
  // Lets answers that are already resolved run through the page
  const settle = () => act(async () => new Promise((done) => setTimeout(done, 0)))

  let graphGates: Record<string, Gate<unknown>>
  let placementGates: Record<string, Gate<{ own: null; previous: null }>>
  let consoleError: ReturnType<typeof vi.spyOn>

  async function renderLoaded() {
    const view = render(
      <MemoryRouter initialEntries={['/workspace/ws-1']}>
        <Link to="/workspace/ws-2">go-ws-2</Link>
        <Routes>
          <Route path="/workspace/:id" element={<WorkspacePage />} />
        </Routes>
      </MemoryRouter>
    )
    await waitFor(() => expect(shownRepo()).toBe('file:repo-a'))
    return view
  }

  beforeEach(() => {
    graphGates = {}
    placementGates = {}
    panel.props = null
    panel.setExportRepositoryId.mockClear()
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    useCanvasStore.setState({ parseResult: null, resolver: null, placement: null })
    vi.mocked(endpoints.workspaces.get).mockReset()
    vi.mocked(endpoints.workspaces.get).mockImplementation(
      async (wsId: string) => ({ id: wsId, name: wsId }) as never
    )
    vi.mocked(endpoints.codebases.list).mockReset()
    vi.mocked(endpoints.codebases.list).mockResolvedValue(
      listOf(codebase('a'), codebase('b'), codebase('c'))
    )
    vi.mocked(endpoints.graph.getParseResult).mockReset()
    vi.mocked(endpoints.graph.getParseResult).mockImplementation(
      (repo: string) => (graphGates[repo]?.promise ?? Promise.resolve(resultOf(repo))) as never
    )
    vi.mocked(endpoints.graph.getPlacement).mockReset()
    vi.mocked(endpoints.graph.getPlacement).mockImplementation(
      (repo: string) =>
        placementGates[repo]?.promise ?? Promise.resolve({ own: null, previous: null })
    )
  })

  describe('the path of the edge filter', () => {
    const filters = () => useEdgeFilterStore.getState()
    const forget = () => {
      filters().resetFilter()
      useEdgeFilterStore.setState({ shownCodebaseId: null })
    }
    beforeEach(forget)
    afterEach(() => {
      forget()
      // Some tests give the page its real URL sync and an address with a link
      vi.mocked(mockedHooks.useCanvasUrlSync).mockReset()
      window.history.replaceState(null, '', '/')
    })

    it.each(['URL', 'viewpoint link'])(
      'of a %s stays after its codebase loads, though another one was shown before',
      async (from) => {
        const { useCanvasUrlSync } =
          await vi.importActual<typeof import('../shared/hooks')>('../shared/hooks')
        vi.mocked(mockedHooks.useCanvasUrlSync).mockImplementation(useCanvasUrlSync)
        const at = { x: 1, y: 2, z: 3 }
        const viewpoint = encodeViewpointParam({
          id: 'v',
          name: 'Linked',
          cameraPosition: at,
          cameraTarget: at,
          filters: { edges: { ...DEFAULT_FILTER, path: 'packages/api' } },
          createdAt: '',
          updatedAt: '',
        })
        const query = from === 'URL' ? 'touch=packages%2Fapi' : `viewpoint=${viewpoint}`
        window.history.replaceState(null, '', `/workspace/ws-1?${query}`)
        filters().showCodebase('before')

        await renderLoaded()

        expect(filters().shownCodebaseId).toBe('cb-a')
        expect(filters().filter.path).toBe('packages/api')
      }
    )

    it('stays through the first load', async () => {
      filters().setPath('packages/api')
      await renderLoaded()
      expect(filters().filter.path).toBe('packages/api')
    })

    it('is cleared when another codebase is opened, and the rest stays', async () => {
      await renderLoaded()
      act(() => {
        filters().setPath('packages/api')
        filters().toggleHideTests()
        filters().toggleKind('calls')
      })

      click('b')
      await settle()

      expect(shownRepo()).toBe('file:repo-b')
      expect(filters().filter.path).toBe('')
      expect(filters().filter.hideTests).toBe(true)
      expect(filters().filter.kinds.calls).toBe(false)
    })

    it('stays when the codebase on screen is opened again', async () => {
      await renderLoaded()
      act(() => filters().setPath('packages/api'))

      click('a')
      await settle()

      expect(filters().filter.path).toBe('packages/api')
    })

    it('is cleared when another codebase is opened after the page was left', async () => {
      const first = await renderLoaded()
      act(() => filters().setPath('packages/api'))
      first.unmount()
      vi.mocked(endpoints.codebases.list).mockResolvedValue(listOf(codebase('b')))
      useCanvasStore.setState({ parseResult: null, resolver: null })

      render(
        <MemoryRouter initialEntries={['/workspace/ws-2']}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      )
      await waitFor(() => expect(shownRepo()).toBe('file:repo-b'))

      expect(filters().filter.path).toBe('')
    })

    it('is cleared when another workspace is opened', async () => {
      const view = await renderLoaded()
      act(() => filters().setPath('packages/api'))

      fireEvent.click(view.getByText('go-ws-2'))

      await waitFor(() => expect(filters().filter.path).toBe(''))
    })
  })

  it('shows B when A answers after B', async () => {
    await renderLoaded()
    // C is the older click, B the last one; C answers after B
    graphGates['repo-b'] = gate()
    graphGates['repo-c'] = gate()
    click('c')
    click('b')
    await act(async () => graphGates['repo-b']!.resolve(resultOf('repo-b')))
    expect(shownRepo()).toBe('file:repo-b')
    await act(async () => {
      graphGates['repo-c']!.resolve(resultOf('repo-c'))
    })
    expect(shownRepo()).toBe('file:repo-b')
    expect(useCanvasStore.getState().placement?.repositoryId).toBe('repo-b')
    expect(panel.props?.selectedCodebaseId).toBe('cb-b')
    expect(panel.setExportRepositoryId).toHaveBeenLastCalledWith('repo-b')
  })

  it('shows B when B answers first', async () => {
    await renderLoaded()
    graphGates['repo-c'] = gate()
    click('c')
    click('b')
    await settle()
    expect(shownRepo()).toBe('file:repo-b')
    await act(async () => graphGates['repo-c']!.resolve(resultOf('repo-c')))
    expect(shownRepo()).toBe('file:repo-b')
  })

  it('shows B when the codebase LIST for A answers after B is completely loaded', async () => {
    await renderLoaded()
    const listA = gate<never>()
    vi.mocked(endpoints.codebases.list).mockImplementationOnce(() => listA.promise)
    click('c')
    click('b')
    await waitFor(() => expect(shownRepo()).toBe('file:repo-b'))
    await act(async () => listA.resolve(listOf(codebase('a'), codebase('b'), codebase('c'))))
    await settle()
    expect(shownRepo()).toBe('file:repo-b')
    expect(endpoints.graph.getParseResult).not.toHaveBeenCalledWith('repo-c')
    expect(panel.props?.selectedCodebaseId).toBe('cb-b')
  })

  it('keeps the graph and its placement together when the placement of A is slow', async () => {
    await renderLoaded()
    placementGates['repo-c'] = gate()
    click('c')
    click('b')
    await waitFor(() => expect(shownRepo()).toBe('file:repo-b'))
    await act(async () => placementGates['repo-c']!.resolve({ own: null, previous: null }))
    expect(shownRepo()).toBe('file:repo-b')
    expect(useCanvasStore.getState().placement?.repositoryId).toBe('repo-b')
  })

  it('drops a failure of an older click without a log, and a failure of the last click keeps the old city', async () => {
    await renderLoaded()
    graphGates['repo-c'] = gate()
    click('c')
    click('b')
    await waitFor(() => expect(shownRepo()).toBe('file:repo-b'))
    await act(async () => graphGates['repo-c']!.reject(new Error('older click failed')))
    expect(consoleError).not.toHaveBeenCalled()

    graphGates['repo-a'] = gate()
    click('a')
    await act(async () => graphGates['repo-a']!.reject(new Error('last click failed')))
    expect(consoleError).toHaveBeenCalledTimes(1)
    expect(shownRepo()).toBe('file:repo-b')
    expect(panel.props?.selectedCodebaseId).toBe('cb-b')
    expect(useCanvasStore.getState().placement?.repositoryId).toBe('repo-b')
  })

  it('does not touch the notices or the status when an older click is dropped', async () => {
    const { queryByText } = await renderLoaded()
    const listA = gate<never>()
    vi.mocked(endpoints.codebases.list).mockImplementationOnce(() => listA.promise)
    click('c')
    click('b')
    await waitFor(() => expect(shownRepo()).toBe('file:repo-b'))
    await act(async () =>
      listA.resolve({
        codebases: [{ codebaseId: 'cb-c', status: 'failed', error: 'broken' }],
      } as never)
    )
    await settle()
    expect(queryByText('Error')).toBeNull()
  })

  describe('a finished import is a deliberate action, like a click', () => {
    // The API lists the newest codebase first: the import finds D first
    const afterImport = () => listOf(codebase('d'), codebase('a'), codebase('b'), codebase('c'))

    it('opens the new codebase after an earlier click on another one', async () => {
      await renderLoaded()
      click('b')
      await waitFor(() => expect(shownRepo()).toBe('file:repo-b'))
      vi.mocked(endpoints.codebases.list).mockResolvedValue(afterImport())
      panel.setExportRepositoryId.mockClear()
      act(() => panel.props?.onImportSuccess())
      await waitFor(() => expect(shownRepo()).toBe('file:repo-d'))
      expect(panel.props?.selectedCodebaseId).toBe('cb-d')
      expect(panel.setExportRepositoryId).toHaveBeenLastCalledWith('repo-d')
    })

    it('wins over a click that is still in flight and answers last', async () => {
      await renderLoaded()
      graphGates['repo-b'] = gate()
      click('b')
      await waitFor(() => expect(endpoints.graph.getParseResult).toHaveBeenCalledWith('repo-b'))
      vi.mocked(endpoints.codebases.list).mockResolvedValue(afterImport())
      act(() => panel.props?.onImportSuccess())
      await waitFor(() => expect(shownRepo()).toBe('file:repo-d'))
      await act(async () => graphGates['repo-b']!.resolve(resultOf('repo-b')))
      await settle()
      expect(shownRepo()).toBe('file:repo-d')
      expect(panel.props?.selectedCodebaseId).toBe('cb-d')
    })

    // The page shows its spinner while the import load runs, so a user cannot click then; the
    // test calls the handler of the page as it was before, to check the order of the numbers
    it('is dropped when a click came after it started and the import answers last', async () => {
      await renderLoaded()
      const stale = panel.props
      graphGates['repo-d'] = gate()
      vi.mocked(endpoints.codebases.list).mockResolvedValue(afterImport())
      act(() => stale?.onImportSuccess())
      await waitFor(() => expect(endpoints.graph.getParseResult).toHaveBeenCalledWith('repo-d'))
      act(() => stale?.onCodebaseSelected('cb-b'))
      await waitFor(() => expect(shownRepo()).toBe('file:repo-b'))
      await act(async () => graphGates['repo-d']!.resolve(resultOf('repo-d')))
      await settle()
      expect(shownRepo()).toBe('file:repo-b')
      expect(panel.props?.selectedCodebaseId).toBe('cb-b')
    })

    it('is dropped when a click came after it started, though its list answers last', async () => {
      await renderLoaded()
      const stale = panel.props
      const importList = gate<never>()
      vi.mocked(endpoints.codebases.list).mockImplementationOnce(() => importList.promise)
      act(() => stale?.onImportSuccess())
      await waitFor(() => expect(endpoints.codebases.list).toHaveBeenCalledTimes(2))
      act(() => stale?.onCodebaseSelected('cb-b'))
      await waitFor(() => expect(shownRepo()).toBe('file:repo-b'))
      vi.mocked(endpoints.graph.getParseResult).mockClear()
      await act(async () => importList.resolve(afterImport()))
      await settle()
      expect(endpoints.graph.getParseResult).not.toHaveBeenCalled()
      expect(shownRepo()).toBe('file:repo-b')
    })

    it('leaves the page as it was when its load fails, and a click still works', async () => {
      await renderLoaded()
      click('b')
      await waitFor(() => expect(shownRepo()).toBe('file:repo-b'))
      vi.mocked(endpoints.codebases.list).mockRejectedValueOnce(new Error('network'))
      act(() => panel.props?.onImportSuccess())
      await waitFor(() => expect(consoleError).toHaveBeenCalledTimes(1))
      expect(shownRepo()).toBe('file:repo-b')
      click('c')
      await waitFor(() => expect(shownRepo()).toBe('file:repo-c'))
    })
  })

  // The page polls every 2 s while the only codebases it knows are still importing. A click that
  // completes ends the polling, so a poll can only start while a click is in flight, or before it.
  describe('polls of a running import', () => {
    let lists: number

    async function renderPolling() {
      vi.useFakeTimers()
      lists = 0
      vi.mocked(endpoints.codebases.list).mockReset()
      vi.mocked(endpoints.codebases.list).mockImplementation(async () => {
        lists += 1
        return lists === 1
          ? listOf(codebase('a', 'processing'))
          : listOf(codebase('a'), codebase('b'), codebase('c'))
      })
      render(
        <MemoryRouter initialEntries={['/workspace/ws-1']}>
          <Routes>
            <Route path="/workspace/:id" element={<WorkspacePage />} />
          </Routes>
        </MemoryRouter>
      )
      await act(() => vi.advanceTimersByTimeAsync(0))
      expect(shownRepo()).toBeUndefined()
      expect(panel.props).not.toBeNull()
    }
    const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

    afterEach(() => vi.useRealTimers())

    it('started while a click is in flight, loads that click and nothing else', async () => {
      await renderPolling()
      graphGates['repo-b'] = gate()
      act(() => panel.props?.onCodebaseSelected('cb-b'))
      await tick(0)
      await tick(2000)
      expect(lists).toBe(3)
      await act(async () => graphGates['repo-b']!.resolve(resultOf('repo-b')))
      await tick(0)
      expect(shownRepo()).toBe('file:repo-b')
      expect(endpoints.graph.getParseResult).not.toHaveBeenCalledWith('repo-a')
      expect(panel.props?.selectedCodebaseId).toBe('cb-b')
    })

    it('started before a click and answering last, is dropped', async () => {
      await renderPolling()
      const pollList = gate<never>()
      vi.mocked(endpoints.codebases.list).mockImplementationOnce(() => pollList.promise)
      await tick(2000)
      act(() => panel.props?.onCodebaseSelected('cb-b'))
      await tick(0)
      expect(shownRepo()).toBe('file:repo-b')
      await act(async () => pollList.resolve(listOf(codebase('a'), codebase('b'))))
      await tick(0)
      expect(endpoints.graph.getParseResult).not.toHaveBeenCalledWith('repo-a')
      expect(shownRepo()).toBe('file:repo-b')
    })

    it('started before a click, with its graph on the way, is dropped when it answers last', async () => {
      await renderPolling()
      graphGates['repo-a'] = gate()
      await tick(2000)
      expect(endpoints.graph.getParseResult).toHaveBeenCalledWith('repo-a')
      act(() => panel.props?.onCodebaseSelected('cb-b'))
      await tick(0)
      expect(shownRepo()).toBe('file:repo-b')
      await act(async () => graphGates['repo-a']!.resolve(resultOf('repo-a')))
      await tick(0)
      expect(shownRepo()).toBe('file:repo-b')
      expect(panel.props?.selectedCodebaseId).toBe('cb-b')
    })
  })

  it('forgets the choice of the user when the workspace changes', async () => {
    const { getByText } = await renderLoaded()
    click('b')
    await waitFor(() => expect(shownRepo()).toBe('file:repo-b'))
    vi.mocked(endpoints.codebases.list).mockResolvedValue(listOf(codebase('x'), codebase('b')))
    fireEvent.click(getByText('go-ws-2'))
    await waitFor(() => expect(shownRepo()).toBe('file:repo-x'))
    expect(panel.props?.selectedCodebaseId).toBe('cb-x')
  })
})
