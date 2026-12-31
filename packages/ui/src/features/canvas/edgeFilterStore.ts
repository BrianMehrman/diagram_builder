/**
 * What the user has chosen to see of the edges
 *
 * A store of its own because the canvas store has no room.
 */

import { create } from 'zustand'
import { DEFAULT_FILTER, type EdgeFilter, type EdgeKind } from './edgeFilter'

/** One connection picked out of all of them, with the ids of the full graph */
export interface ChosenConnection {
  edgeId: string
  source: string
  target: string
}

interface EdgeFilterState {
  filter: EdgeFilter
  /** Not a part of the filter: it ends with the selection of its source */
  chosen: ChosenConnection | null
  chooseConnection: (chosen: ChosenConnection | null) => void
  toggleKind: (kind: EdgeKind) => void
  resetFilter: () => void
}

export const useEdgeFilterStore = create<EdgeFilterState>((set) => ({
  filter: DEFAULT_FILTER,
  chosen: null,
  chooseConnection: (chosen) => set({ chosen }),
  toggleKind: (kind) =>
    set(({ filter }) => ({
      filter: { ...filter, kinds: { ...filter.kinds, [kind]: !filter.kinds[kind] } },
    })),
  resetFilter: () => set({ filter: DEFAULT_FILTER }),
}))
