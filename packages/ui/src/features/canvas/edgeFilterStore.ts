/**
 * What the user has chosen to see of the edges
 *
 * A store of its own because the canvas store has no room.
 */

import { create } from 'zustand'
import type { EdgeFilter, EdgeKind } from './edgeFilter'

const SHOW_ALL: EdgeFilter = { kinds: { calls: true, imports: true, inheritance: true } }

interface EdgeFilterState {
  filter: EdgeFilter
  toggleKind: (kind: EdgeKind) => void
  resetFilter: () => void
}

export const useEdgeFilterStore = create<EdgeFilterState>((set) => ({
  filter: SHOW_ALL,
  toggleKind: (kind) =>
    set(({ filter }) => ({
      filter: { ...filter, kinds: { ...filter.kinds, [kind]: !filter.kinds[kind] } },
    })),
  resetFilter: () => set({ filter: SHOW_ALL }),
}))
