/**
 * SearchBarModal Component
 *
 * Modal search interface with Radix UI Dialog, fuzzy autocomplete,
 * and camera flight integration
 */

import React, { useEffect, useRef, useCallback, useMemo } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useSearchStore } from './searchStore'
import { searchNodes, initializeSearchIndex } from './fuzzySearch'
import { useDebounce } from '../../shared/hooks'
import { getNodeIcon } from '../canvas/components/nodeIcon'
import { useEdgeIndex } from '../canvas/hooks/useEdgeIndex'
import { useCanvasStore } from '../canvas/store'
import { useEdgeFilterStore } from '../canvas/edgeFilterStore'
import { ConnectionResults } from './ConnectionResults'
import { hasArrow, parseConnectionQuery, searchConnections } from './connectionSearch'
import type { ConnectionMatch } from './connectionSearch'
import type { IVMNode, Position3D } from '../../shared/types'

/**
 * Props for SearchBarModal
 */
interface SearchBarModalProps {
  nodes: IVMNode[]
  onNodeSelect: (nodeId: string, position?: Position3D) => void
}

/**
 * SearchBarModal Component
 *
 * A modal dialog for searching code elements with fuzzy matching,
 * keyboard navigation, and camera flight on selection.
 */
export function SearchBarModal({
  nodes,
  onNodeSelect,
}: SearchBarModalProps): React.ReactElement | null {
  const inputRef = useRef<HTMLInputElement>(null)

  // Store state
  const isOpen = useSearchStore((state) => state.isOpen)
  const query = useSearchStore((state) => state.query)
  const results = useSearchStore((state) => state.results)
  const selectedIndex = useSearchStore((state) => state.selectedIndex)
  const connections = useSearchStore((state) => state.connections)
  const connectionTotal = useSearchStore((state) => state.connectionTotal)

  // Connections come from the full graph, whatever the view shows
  const graph = useCanvasStore((state) => state.parseResult?.graph)
  const edgeIndex = useEdgeIndex()
  const selectNode = useCanvasStore((state) => state.selectNode)
  const chooseConnection = useEdgeFilterStore((state) => state.chooseConnection)

  // Store actions
  const closeSearch = useSearchStore((state) => state.closeSearch)
  const setQuery = useSearchStore((state) => state.setQuery)
  const setResults = useSearchStore((state) => state.setResults)
  const setConnections = useSearchStore((state) => state.setConnections)
  const selectNext = useSearchStore((state) => state.selectNext)
  const selectPrevious = useSearchStore((state) => state.selectPrevious)
  const selectFirst = useSearchStore((state) => state.selectFirst)
  const selectLast = useSearchStore((state) => state.selectLast)
  const addToHistory = useSearchStore((state) => state.addToHistory)

  // Debounce query for performance
  const debouncedQuery = useDebounce(query, 50)

  // Initialize search index when nodes change
  useEffect(() => {
    if (nodes.length > 0) {
      initializeSearchIndex(nodes)
    }
  }, [nodes])

  const findConnections = useCallback(
    (text: string) =>
      graph && edgeIndex ? searchConnections(graph, edgeIndex, text) : { matches: [], total: 0 },
    [graph, edgeIndex]
  )

  // Perform search when debounced query changes
  useEffect(() => {
    if (hasArrow(debouncedQuery)) {
      const { matches, total } = findConnections(debouncedQuery)
      setConnections(matches, total)
    } else {
      setResults(debouncedQuery.trim() ? searchNodes(debouncedQuery) : [])
    }
  }, [debouncedQuery, findConnections, setConnections, setResults])

  // The arrow keys, Home and End can leave the visible part of the list
  useEffect(() => {
    const row = document.getElementById(`search-result-${selectedIndex}`)
    // Not in every environment: jsdom has no scrolling
    row?.scrollIntoView?.({ block: 'nearest' })
  }, [selectedIndex, results, connections])

  // Handle node selection
  const handleNodeSelect = useCallback(
    (node: IVMNode) => {
      if (query.trim()) {
        addToHistory(query)
      }
      closeSearch()
      onNodeSelect(node.id, node.position)
    },
    [query, addToHistory, closeSearch, onNodeSelect]
  )

  // A chosen connection: its source is selected and it is marked at once, then the camera flies
  const handleConnectionSelect = useCallback(
    ({ edge, source, target }: ConnectionMatch) => {
      selectNode(source.id)
      chooseConnection({ edgeId: edge.id, source: source.id, target: target.id })
      handleNodeSelect(source)
    },
    [selectNode, chooseConnection, handleNodeSelect]
  )

  // Handle keyboard navigation
  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      switch (event.key) {
        case 'ArrowDown':
          event.preventDefault()
          selectNext()
          break
        case 'ArrowUp':
          event.preventDefault()
          selectPrevious()
          break
        case 'Enter': {
          event.preventDefault()
          // Right after typing the results are not there yet: search now, do not lose the key
          const isWaiting = query !== debouncedQuery && query.trim() !== ''
          if (hasArrow(query)) {
            const match =
              connections[selectedIndex] ??
              (isWaiting ? findConnections(query).matches[0] : undefined)
            if (match) handleConnectionSelect(match)
          } else {
            const node = results[selectedIndex] ?? (isWaiting ? searchNodes(query)[0] : undefined)
            if (node) handleNodeSelect(node)
          }
          break
        }
        case 'Home':
          event.preventDefault()
          selectFirst()
          break
        case 'End':
          event.preventDefault()
          selectLast()
          break
        // Escape is handled by Radix Dialog
      }
    },
    [
      query,
      debouncedQuery,
      results,
      connections,
      findConnections,
      selectedIndex,
      selectNext,
      selectPrevious,
      selectFirst,
      selectLast,
      handleNodeSelect,
      handleConnectionSelect,
    ]
  )

  // Handle input change
  const handleInputChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setQuery(event.target.value)
    },
    [setQuery]
  )

  // Handle clear button
  const handleClear = useCallback(() => {
    setQuery('')
    inputRef.current?.focus()
  }, [setQuery])

  // Handle result click
  const handleResultClick = useCallback(
    (node: IVMNode) => {
      handleNodeSelect(node)
    },
    [handleNodeSelect]
  )

  // Handle dialog open/close change
  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        closeSearch()
      }
    },
    [closeSearch]
  )

  // Only one of the two lists is filled
  const listLength = connections.length || results.length

  // Compute aria-activedescendant
  const activeDescendant = useMemo(() => {
    if (selectedIndex >= 0 && selectedIndex < listLength) {
      return `search-result-${selectedIndex}`
    }
    return undefined
  }, [selectedIndex, listLength])

  const isConnectionQuery = hasArrow(query)
  const showHelp = isConnectionQuery && !parseConnectionQuery(query)
  const showEmptyState = query.trim() && listLength === 0 && !showHelp
  const noun = isConnectionQuery ? 'connections' : 'matches'
  const found = connections.length
    ? `${connectionTotal} connections`
    : results.length
      ? `${results.length} results`
      : ''

  return (
    <Dialog.Root open={isOpen} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        {/* Overlay */}
        <Dialog.Overlay
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 transition-opacity duration-200"
          data-testid="search-modal-overlay"
        />

        {/* Content */}
        <Dialog.Content
          role="dialog"
          className="fixed top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/4 max-w-2xl w-full mx-4 bg-white dark:bg-gray-900 rounded-lg shadow-xl z-50 transition-all duration-200"
          aria-modal="true"
          aria-labelledby="search-modal-title"
          aria-describedby={undefined}
          onKeyDown={handleKeyDown}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            inputRef.current?.focus()
          }}
        >
          {/* Visually hidden title for accessibility */}
          <Dialog.Title id="search-modal-title" className="sr-only">
            Search code elements
          </Dialog.Title>

          {/* Search input */}
          <div className="p-4 border-b border-gray-200 dark:border-gray-700">
            <div className="relative">
              {/* Search icon */}
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </div>

              {/* Input */}
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-controls="search-results"
                aria-expanded={listLength > 0}
                aria-activedescendant={activeDescendant}
                aria-label="Search for files, classes, methods"
                value={query}
                onChange={handleInputChange}
                placeholder="Search files, classes, methods..."
                className="w-full py-3 pl-10 pr-10 text-gray-900 dark:text-white bg-transparent border-0 focus:outline-none focus:ring-0 placeholder-gray-400"
              />

              {/* Clear button */}
              {query && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                  aria-label="Clear search"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              )}
            </div>
          </div>

          {/* Results list */}
          {results.length > 0 && (
            <div
              id="search-results"
              role="listbox"
              aria-label={`${results.length} results found`}
              className="max-h-96 overflow-y-auto"
            >
              {results.map((node, index) => (
                <div
                  key={node.id}
                  id={`search-result-${index}`}
                  role="option"
                  aria-selected={index === selectedIndex}
                  tabIndex={-1}
                  onClick={() => handleResultClick(node)}
                  className={`px-4 py-3 cursor-pointer transition-colors ${
                    index === selectedIndex
                      ? 'bg-blue-50 dark:bg-blue-900/30 border-l-4 border-blue-500'
                      : 'hover:bg-gray-50 dark:hover:bg-gray-800 border-l-4 border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xl flex-shrink-0">{getNodeIcon(node.type)}</span>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-gray-900 dark:text-white truncate">
                        {node.metadata.label}
                      </div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2">
                        <span className="capitalize">{node.type}</span>
                        <span>·</span>
                        <span className="truncate">{node.id}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {connections.length > 0 && (
            <ConnectionResults
              matches={connections}
              total={connectionTotal}
              selectedIndex={selectedIndex}
              onSelect={handleConnectionSelect}
            />
          )}

          {showHelp && (
            <div className="px-4 py-8 text-center text-gray-500 dark:text-gray-400">
              <p>Type a name before or after the arrow</p>
              <p className="text-sm mt-1">For example: parser -&gt; logger</p>
            </div>
          )}

          {/* Empty state */}
          {showEmptyState && (
            <div className="px-4 py-8 text-center text-gray-500 dark:text-gray-400">
              <p>
                No {noun} found for "{query}"
              </p>
              <p className="text-sm mt-1">Try a different search term</p>
            </div>
          )}

          {/* Screen reader announcement */}
          <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
            {found
              ? `${found} for "${query}"`
              : showEmptyState
                ? `No ${isConnectionQuery ? 'connections' : 'results'} for "${query}"`
                : ''}
          </div>

          {/* Keyboard shortcuts hint */}
          <div className="px-4 py-2 border-t border-gray-200 dark:border-gray-700 text-xs text-gray-400 flex items-center gap-4">
            <span>
              <kbd className="px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-gray-600 dark:text-gray-300">
                ↑↓
              </kbd>{' '}
              Navigate
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-gray-600 dark:text-gray-300">
                Enter
              </kbd>{' '}
              Select
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-gray-600 dark:text-gray-300">
                Esc
              </kbd>{' '}
              Close
            </span>
            <span className="ml-auto">Tip: a -&gt; b finds connections</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
