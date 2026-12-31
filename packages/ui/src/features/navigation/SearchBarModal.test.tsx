/**
 * SearchBarModal Tests
 *
 * Tests for SearchBarModal component - the modal search interface
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SearchBarModal } from './SearchBarModal'
import { useSearchStore } from './searchStore'
import { initializeSearchIndex, clearSearchIndex } from './fuzzySearch'
import { useCanvasStore } from '../canvas/store'
import { useEdgeFilterStore } from '../canvas/edgeFilterStore'
import { createGraph, toParseResult } from '../canvas/skins/conformanceFixtures'
import type { IVMEdge, IVMNode } from '../../shared/types'

// Mock nodes for testing
const mockNodes: IVMNode[] = [
  {
    id: 'node-1',
    type: 'file',
    metadata: { label: 'AuthService.ts', path: 'src/services/AuthService.ts' },
    lod: 1,
    position: { x: 0, y: 0, z: 0 },
  },
  {
    id: 'node-2',
    type: 'class',
    metadata: { label: 'AuthController', path: 'src/controllers/AuthController.ts' },
    lod: 1,
    position: { x: 10, y: 0, z: 0 },
  },
  {
    id: 'node-3',
    type: 'function',
    metadata: { label: 'authenticate', path: 'src/utils/auth.ts' },
    lod: 2,
    position: { x: 20, y: 0, z: 0 },
  },
]

// Helper to render component with store already in desired state
function renderSearchModal(
  options: {
    isOpen?: boolean
    query?: string
    results?: IVMNode[]
    selectedIndex?: number
    onNodeSelect?: (nodeId: string, position?: { x: number; y: number; z: number }) => void
  } = {}
) {
  const { isOpen = true, query, results, selectedIndex, onNodeSelect = vi.fn() } = options

  // Set store state
  if (isOpen) {
    useSearchStore.getState().openSearch()
  }
  if (query !== undefined) {
    useSearchStore.getState().setQuery(query)
  }
  if (results !== undefined) {
    useSearchStore.getState().setResults(results)
  }
  if (selectedIndex !== undefined) {
    useSearchStore.getState().selectByIndex(selectedIndex)
  }

  return render(<SearchBarModal nodes={mockNodes} onNodeSelect={onNodeSelect} />)
}

describe('SearchBarModal', () => {
  beforeEach(() => {
    // Reset search store
    useSearchStore.getState().closeSearch()
    useSearchStore.getState().clearHistory()
    // Initialize fuzzy search index
    initializeSearchIndex(mockNodes)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    clearSearchIndex()
  })

  describe('rendering', () => {
    it('renders when isOpen is true', () => {
      renderSearchModal({ isOpen: true })

      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })

    it('does not render when isOpen is false', () => {
      useSearchStore.getState().closeSearch()
      render(<SearchBarModal nodes={mockNodes} onNodeSelect={vi.fn()} />)

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('has required accessibility attributes', () => {
      renderSearchModal({ isOpen: true })

      const dialog = screen.getByRole('dialog')
      expect(dialog).toHaveAttribute('aria-modal', 'true')
      expect(dialog).toHaveAttribute('aria-labelledby')
    })

    it('renders visually hidden title for accessibility', () => {
      renderSearchModal({ isOpen: true })

      // Title should exist but be sr-only
      const title = screen.getByText('Search code elements')
      expect(title).toBeInTheDocument()
      expect(title).toHaveClass('sr-only')
    })

    it('renders search input with combobox role', () => {
      renderSearchModal({ isOpen: true })

      const input = screen.getByRole('combobox')
      expect(input).toBeInTheDocument()
      expect(input).toHaveAttribute('aria-autocomplete', 'list')
    })
  })

  describe('focus management', () => {
    it('focuses search input when modal opens', async () => {
      renderSearchModal({ isOpen: true })

      await waitFor(() => {
        const input = screen.getByRole('combobox')
        expect(document.activeElement).toBe(input)
      })
    })
  })

  describe('search input', () => {
    it('updates query in store when typing', async () => {
      renderSearchModal({ isOpen: true })
      const user = userEvent.setup()

      const input = screen.getByRole('combobox')
      await user.type(input, 'auth')

      expect(useSearchStore.getState().query).toBe('auth')
    })

    it('shows clear button when query is not empty', () => {
      renderSearchModal({ isOpen: true, query: 'test' })

      const clearButton = screen.getByLabelText('Clear search')
      expect(clearButton).toBeInTheDocument()
    })

    it('clears query when clear button is clicked', async () => {
      renderSearchModal({ isOpen: true, query: 'test' })
      const user = userEvent.setup()

      const clearButton = screen.getByLabelText('Clear search')
      await user.click(clearButton)

      expect(useSearchStore.getState().query).toBe('')
    })
  })

  describe('results display', () => {
    it('displays results when available', () => {
      renderSearchModal({ isOpen: true, query: 'auth', results: mockNodes })

      expect(screen.getByText('AuthService.ts')).toBeInTheDocument()
      expect(screen.getByText('AuthController')).toBeInTheDocument()
    })

    it('displays node icons based on type', () => {
      renderSearchModal({ isOpen: true, query: 'auth', results: mockNodes })

      // File icon should be present
      expect(screen.getByText('📄')).toBeInTheDocument()
      // Class icon
      expect(screen.getByText('🏛️')).toBeInTheDocument()
      // Function icon
      expect(screen.getByText('⚡')).toBeInTheDocument()
    })

    it('displays node type and id as secondary info', () => {
      renderSearchModal({ isOpen: true, query: 'auth', results: [mockNodes[0]] })

      expect(screen.getByText(/file/i)).toBeInTheDocument()
      expect(screen.getByText(/node-1/i)).toBeInTheDocument()
    })

    it('highlights selected result', () => {
      renderSearchModal({ isOpen: true, query: 'auth', results: mockNodes })
      // setResults auto-selects first item (index 0)

      const results = screen.getAllByRole('option')
      expect(results[0]).toHaveAttribute('aria-selected', 'true')
    })

    it('shows results listbox with role', () => {
      renderSearchModal({ isOpen: true, query: 'auth', results: mockNodes })

      const listbox = screen.getByRole('listbox')
      expect(listbox).toBeInTheDocument()
    })
  })

  describe('empty state', () => {
    it('shows empty state when query has no matches', () => {
      renderSearchModal({
        isOpen: true,
        query: 'xyznonexistent',
        results: [],
      })

      expect(screen.getByText(/no matches found/i)).toBeInTheDocument()
    })

    it('shows query in empty state message', () => {
      renderSearchModal({
        isOpen: true,
        query: 'xyztest',
        results: [],
      })

      // Use more specific query - the visible empty state message
      expect(screen.getByText(/No matches found for "xyztest"/)).toBeInTheDocument()
    })
  })

  describe('keyboard navigation', () => {
    it('navigates down with ArrowDown', async () => {
      renderSearchModal({ isOpen: true, query: 'auth', results: mockNodes })
      const user = userEvent.setup()

      const input = screen.getByRole('combobox')
      await user.type(input, '{ArrowDown}')

      expect(useSearchStore.getState().selectedIndex).toBe(1)
    })

    it('navigates up with ArrowUp', async () => {
      renderSearchModal({
        isOpen: true,
        query: 'auth',
        results: mockNodes,
      })
      const user = userEvent.setup()

      // Move down twice first to get to index 2
      const input = screen.getByRole('combobox')
      await user.type(input, '{ArrowDown}{ArrowDown}')
      expect(useSearchStore.getState().selectedIndex).toBe(2)

      // Now navigate up
      await user.type(input, '{ArrowUp}')
      expect(useSearchStore.getState().selectedIndex).toBe(1)
    })

    it('selects node with Enter key', async () => {
      const onNodeSelect = vi.fn()
      renderSearchModal({
        isOpen: true,
        query: 'auth',
        results: mockNodes,
        onNodeSelect,
      })
      const user = userEvent.setup()

      const input = screen.getByRole('combobox')
      await user.type(input, '{Enter}')

      expect(onNodeSelect).toHaveBeenCalledWith('node-1', mockNodes[0].position)
    })

    it('selects the best match when Enter comes before the results do', async () => {
      const onNodeSelect = vi.fn()
      renderSearchModal({ onNodeSelect })
      const input = screen.getByRole('combobox')

      // Both in one go: the search waits for a pause in the typing
      fireEvent.change(input, { target: { value: 'AuthController' } })
      fireEvent.keyDown(input, { key: 'Enter' })

      expect(onNodeSelect).toHaveBeenCalledWith('node-2', mockNodes[1]!.position)
      expect(useSearchStore.getState().isOpen).toBe(false)
    })

    it('stays open on Enter when nothing matches', () => {
      const onNodeSelect = vi.fn()
      renderSearchModal({ onNodeSelect })
      const input = screen.getByRole('combobox')

      fireEvent.change(input, { target: { value: 'zzqqxx' } })
      fireEvent.keyDown(input, { key: 'Enter' })

      expect(onNodeSelect).not.toHaveBeenCalled()
      expect(useSearchStore.getState().isOpen).toBe(true)
    })

    it('closes modal with Escape key', async () => {
      renderSearchModal({ isOpen: true })
      const user = userEvent.setup()

      const input = screen.getByRole('combobox')
      await user.type(input, '{Escape}')

      expect(useSearchStore.getState().isOpen).toBe(false)
    })

    it('jumps to first result with Home key', async () => {
      renderSearchModal({
        isOpen: true,
        query: 'auth',
        results: mockNodes,
        selectedIndex: 2,
      })
      const user = userEvent.setup()

      const input = screen.getByRole('combobox')
      await user.type(input, '{Home}')

      expect(useSearchStore.getState().selectedIndex).toBe(0)
    })

    it('jumps to last result with End key', async () => {
      renderSearchModal({ isOpen: true, query: 'auth', results: mockNodes })
      const user = userEvent.setup()

      const input = screen.getByRole('combobox')
      await user.type(input, '{End}')

      expect(useSearchStore.getState().selectedIndex).toBe(2)
    })
  })

  describe('node selection', () => {
    it('calls onNodeSelect when result is clicked', async () => {
      const onNodeSelect = vi.fn()
      renderSearchModal({
        isOpen: true,
        query: 'auth',
        results: mockNodes,
        onNodeSelect,
      })
      const user = userEvent.setup()

      const results = screen.getAllByRole('option')
      await user.click(results[0])

      expect(onNodeSelect).toHaveBeenCalledWith('node-1', mockNodes[0].position)
    })

    it('closes modal after selection', async () => {
      renderSearchModal({ isOpen: true, query: 'auth', results: mockNodes })
      const user = userEvent.setup()

      const results = screen.getAllByRole('option')
      await user.click(results[0])

      expect(useSearchStore.getState().isOpen).toBe(false)
    })

    it('adds query to history on selection', async () => {
      renderSearchModal({
        isOpen: true,
        query: 'auth',
        results: mockNodes,
      })
      const user = userEvent.setup()

      const results = screen.getAllByRole('option')
      await user.click(results[0])

      expect(useSearchStore.getState().searchHistory).toContain('auth')
    })
  })

  describe('overlay and closing', () => {
    it('closes when overlay is clicked', async () => {
      renderSearchModal({ isOpen: true })
      const user = userEvent.setup()

      const overlay = screen.getByTestId('search-modal-overlay')
      await user.click(overlay)

      expect(useSearchStore.getState().isOpen).toBe(false)
    })
  })

  describe('screen reader announcements', () => {
    it('announces result count with aria-live region', () => {
      renderSearchModal({
        isOpen: true,
        query: 'auth',
        results: mockNodes,
      })

      const liveRegion = screen.getByRole('status')
      expect(liveRegion).toHaveAttribute('aria-live', 'polite')
      expect(liveRegion).toHaveTextContent(/3 results/i)
    })
  })

  describe('connections', () => {
    const fn = (id: string, label: string, type: IVMNode['type'] = 'function'): IVMNode => ({
      id,
      type,
      metadata: { label, path: `/repo/src/${id}.ts` },
      lod: 1,
      position: { x: 1, y: 2, z: 3 },
    })
    const call = (source: string, target: string, uncertain = false): IVMEdge => ({
      id: `${source}-${target}`,
      source,
      target,
      type: 'calls',
      lod: 1,
      metadata: uncertain ? { properties: { uncertain: true } } : {},
    })
    const method = fn('run', 'Db.runQuery', 'method')
    const nodes = [method, fn('log', 'log'), fn('open', 'open')]

    function load(graphNodes: IVMNode[], edges: IVMEdge[]) {
      useCanvasStore.setState({
        parseResult: {
          graph: { nodes: graphNodes, edges, metadata: { rootPath: '/repo' } },
        } as never,
      })
    }

    function open(onNodeSelect = vi.fn()) {
      renderSearchModal({ onNodeSelect })
      return { onNodeSelect, input: screen.getByRole('combobox'), user: userEvent.setup() }
    }

    const rows = () => screen.queryAllByRole('option')

    beforeEach(() => {
      useCanvasStore.getState().reset()
      useEdgeFilterStore.getState().chooseConnection(null)
      load(nodes, [call('run', 'log'), call('run', 'open', true)])
    })
    afterEach(() => useCanvasStore.setState({ parseResult: null }))

    it('lists the connections with source, type and target', async () => {
      const { input, user } = open()

      await user.type(input, 'runQuery ->')

      await waitFor(() => expect(rows()).toHaveLength(2))
      expect(rows()[0]).toHaveAccessibleName(/Db\.runQuery\s*calls\s*log/)
      expect(rows()[0]).not.toHaveAccessibleName(/matched by name only/)
      expect(rows()[1]).toHaveAccessibleName(/open.*matched by name only/)
      expect(rows()[1]).toHaveTextContent('?')
      expect(screen.getByRole('status')).toHaveTextContent(/2 connections/)
      expect(screen.queryByText(/ of 2/)).not.toBeInTheDocument()
    })

    it('says how many connections are not listed', async () => {
      const targets = Array.from({ length: 23 }, (_, i) => fn(`t${i}`, `t${i}`))
      load(
        [method, ...targets],
        targets.map((target) => call('run', target.id))
      )
      const { input, user } = open()

      await user.type(input, 'runQuery ->')

      expect(await screen.findByText('20 of 23')).toBeInTheDocument()
      expect(rows()).toHaveLength(20)
    })

    it('shows help for an arrow alone', async () => {
      const { input, user, onNodeSelect } = open()

      await user.type(input, '->{Enter}')

      expect(screen.getByText(/type a name before or after the arrow/i)).toBeInTheDocument()
      expect(rows()).toHaveLength(0)
      expect(screen.queryByText(/no .* found/i)).not.toBeInTheDocument()
      expect(onNodeSelect).not.toHaveBeenCalled()
    })

    it('says when no connection matches', async () => {
      const { input, user } = open()

      await user.type(input, 'log -> open')

      expect(await screen.findByText(/no connections found/i)).toBeInTheDocument()
    })

    it('moves with the keys and chooses the source with Enter', async () => {
      load(nodes, [call('run', 'log'), call('open', 'log')])
      const { input, user, onNodeSelect } = open()
      await user.type(input, '-> log')
      await waitFor(() => expect(rows()).toHaveLength(2))
      const selected = () => rows().findIndex((r) => r.getAttribute('aria-selected') === 'true')

      await user.keyboard('{ArrowDown}')
      expect(selected()).toBe(1)
      await user.keyboard('{ArrowUp}')
      expect(selected()).toBe(0)
      await user.keyboard('{End}')
      expect(selected()).toBe(1)
      await user.keyboard('{Home}')
      expect(selected()).toBe(0)
      expect(input).toHaveAttribute('aria-activedescendant', rows()[0]!.id)

      await user.keyboard('{ArrowDown}{Enter}')

      expect(onNodeSelect).toHaveBeenCalledWith('open', { x: 1, y: 2, z: 3 })
      expect(useSearchStore.getState().isOpen).toBe(false)
    })

    it('chooses the source of the clicked connection', async () => {
      const { input, user, onNodeSelect } = open()
      await user.type(input, '-> log')
      await waitFor(() => expect(rows()).toHaveLength(1))

      await user.click(rows()[0]!)

      expect(onNodeSelect).toHaveBeenCalledWith('run', method.position)
      expect(useSearchStore.getState().isOpen).toBe(false)
      expect(useSearchStore.getState().searchHistory).toContain('-> log')
    })

    it.each(['click', 'Enter'])(
      'selects the source and chooses the connection before the flight, by %s',
      async (way) => {
        const atFlight: unknown[] = []
        const { input, user } = open(
          vi.fn(() =>
            atFlight.push([
              useCanvasStore.getState().selectedNodeId,
              useEdgeFilterStore.getState().chosen,
            ])
          )
        )
        await user.type(input, '-> open')
        await waitFor(() => expect(rows()).toHaveLength(1))

        if (way === 'click') await user.click(rows()[0]!)
        else await user.keyboard('{Enter}')

        expect(atFlight).toEqual([['run', { edgeId: 'run-open', source: 'run', target: 'open' }]])
      }
    )

    it('takes the first match when Enter comes before the list does', () => {
      const { input, onNodeSelect } = open()

      fireEvent.change(input, { target: { value: '-> log' } })
      fireEvent.keyDown(input, { key: 'Enter' })

      expect(onNodeSelect).toHaveBeenCalledWith('run', method.position)
      expect(useEdgeFilterStore.getState().chosen?.edgeId).toBe('run-log')
    })

    it('tells how to search for connections', () => {
      open()

      expect(screen.getByText('Tip: a -> b finds connections')).toBeInTheDocument()
    })
  })

  describe('a long list', () => {
    /** The ids of the rows that were scrolled into view; jsdom cannot scroll */
    let scrolled: string[]

    beforeEach(() => {
      scrolled = []
      window.Element.prototype.scrollIntoView = function (this: { id: string }, options) {
        expect(options).toEqual({ block: 'nearest' })
        scrolled.push(this.id)
      }
    })
    afterEach(() => {
      Reflect.deleteProperty(window.Element.prototype, 'scrollIntoView')
      useCanvasStore.setState({ parseResult: null })
    })

    const press = (key: string) => fireEvent.keyDown(screen.getByRole('combobox'), { key })
    const selected = () => screen.getByRole('option', { selected: true }).id

    function follows() {
      for (const key of ['ArrowDown', 'End', 'ArrowUp', 'Home']) {
        press(key)
        expect(scrolled.at(-1)).toBe(selected())
      }
    }

    it('keeps the selected node in view', () => {
      renderSearchModal({ query: 'auth' })
      act(() => useSearchStore.getState().setResults(mockNodes))
      follows()
    })

    it('keeps the selected connection in view', async () => {
      const edges = [
        ['node-1', 'node-2'],
        ['node-1', 'node-3'],
        ['node-2', 'node-3'],
      ].map(
        ([source, target]): IVMEdge => ({
          id: `${source}-${target}`,
          source: source!,
          target: target!,
          type: 'calls',
          lod: 2,
          metadata: {},
        })
      )
      useCanvasStore.setState({ parseResult: toParseResult(createGraph(mockNodes, edges)) })
      renderSearchModal({ query: 'auth ->' })
      await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(3))
      follows()
    })
  })
})
