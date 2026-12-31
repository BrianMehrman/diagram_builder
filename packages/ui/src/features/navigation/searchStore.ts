/**
 * Search Store
 *
 * Zustand store for SearchBarModal state management
 */

import { create } from 'zustand'
import type { ConnectionMatch } from './connectionSearch'
import type { IVMNode } from '../../shared/types'

/**
 * Search store state and actions
 */
interface SearchStore {
  // State
  isOpen: boolean
  query: string
  results: IVMNode[]
  /** Filled instead of `results` when the query asks for connections */
  connections: ConnectionMatch[]
  /** All connections that match, also those not in `connections` */
  connectionTotal: number
  selectedIndex: number
  searchHistory: string[]

  // Actions (verb-first naming per project-context.md)
  openSearch: () => void
  closeSearch: () => void
  setQuery: (query: string) => void
  setResults: (results: IVMNode[]) => void
  setConnections: (connections: ConnectionMatch[], total: number) => void
  selectNext: () => void
  selectPrevious: () => void
  selectFirst: () => void
  selectLast: () => void
  selectByIndex: (index: number) => void
  addToHistory: (query: string) => void
  clearHistory: () => void
  resetSearch: () => void
}

/** Length of the list in use: only one of the two is filled */
const listLength = ({ results, connections }: SearchStore): number =>
  connections.length || results.length

/**
 * Search store
 */
export const useSearchStore = create<SearchStore>((set) => ({
  // Initial state
  isOpen: false,
  query: '',
  results: [],
  connections: [],
  connectionTotal: 0,
  selectedIndex: -1,
  searchHistory: [],

  // Actions
  openSearch: () => set({ isOpen: true }),

  closeSearch: () =>
    set({
      isOpen: false,
      query: '',
      results: [],
      connections: [],
      connectionTotal: 0,
      selectedIndex: -1,
    }),

  setQuery: (query) => set({ query, selectedIndex: -1 }),

  setResults: (results) =>
    set({
      results,
      connections: [],
      connectionTotal: 0,
      selectedIndex: results.length > 0 ? 0 : -1,
    }),

  setConnections: (connections, connectionTotal) =>
    set({
      results: [],
      connections,
      connectionTotal,
      selectedIndex: connections.length > 0 ? 0 : -1,
    }),

  selectNext: () =>
    set((state) => {
      const length = listLength(state)
      return { selectedIndex: length > 0 ? (state.selectedIndex + 1) % length : -1 }
    }),

  selectPrevious: () =>
    set((state) => {
      const length = listLength(state)
      return { selectedIndex: length > 0 ? (state.selectedIndex - 1 + length) % length : -1 }
    }),

  selectFirst: () => set({ selectedIndex: 0 }),

  selectLast: () => set((state) => ({ selectedIndex: listLength(state) - 1 })),

  selectByIndex: (index) => set({ selectedIndex: index }),

  addToHistory: (query) =>
    set((state) => ({
      searchHistory: [query, ...state.searchHistory.filter((q) => q !== query)].slice(0, 5),
    })),

  clearHistory: () => set({ searchHistory: [] }),

  resetSearch: () =>
    set({
      query: '',
      results: [],
      connections: [],
      connectionTotal: 0,
      selectedIndex: -1,
    }),
}))
