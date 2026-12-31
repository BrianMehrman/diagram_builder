/**
 * What the user has chosen to see of the edges
 *
 * A store of its own because the canvas store has no room.
 */

import { create } from 'zustand'
import { DEFAULT_FILTER, type EdgeFilter, type EdgeKind } from './edgeFilter'

interface EdgeFilterState {
  filter: EdgeFilter
  toggleKind: (kind: EdgeKind) => void
  resetFilter: () => void
}

export const useEdgeFilterStore = create<EdgeFilterState>((set) => ({
  filter: DEFAULT_FILTER,
  toggleKind: (kind) =>
    set(({ filter }) => ({
      filter: { ...filter, kinds: { ...filter.kinds, [kind]: !filter.kinds[kind] } },
    })),
  resetFilter: () => set({ filter: DEFAULT_FILTER }),
}))
