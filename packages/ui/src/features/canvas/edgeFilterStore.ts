/**
 * What the user has chosen to see of the edges
 *
 * A store of its own because the canvas store has no room.
 */

import { create } from 'zustand'
import { DEFAULT_FILTER, type EdgeDirection, type EdgeFilter, type EdgeKind } from './edgeFilter'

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
  /** Counts the settings of the path from any side, so that its text field can follow them */
  pathRevision: number
  /** The codebase the path was set for */
  shownCodebaseId: string | null
  chooseConnection: (chosen: ChosenConnection | null) => void
  toggleKind: (kind: EdgeKind) => void
  setPath: (path: string) => void
  toggleHideTests: () => void
  toggleHideUncertain: () => void
  setDirection: (direction: EdgeDirection) => void
  /** A path belongs to one codebase: another one clears it, the first one keeps it */
  showCodebase: (codebaseId: string) => void
  resetFilter: () => void
}

const withPath = ({ filter, pathRevision }: EdgeFilterState, path: string) => ({
  filter: { ...filter, path },
  pathRevision: pathRevision + 1,
})

export const useEdgeFilterStore = create<EdgeFilterState>((set) => ({
  filter: DEFAULT_FILTER,
  chosen: null,
  pathRevision: 0,
  shownCodebaseId: null,
  chooseConnection: (chosen) => set({ chosen }),
  toggleKind: (kind) =>
    set(({ filter }) => ({
      filter: { ...filter, kinds: { ...filter.kinds, [kind]: !filter.kinds[kind] } },
    })),
  setPath: (path) => set((state) => withPath(state, path)),
  toggleHideTests: () =>
    set(({ filter }) => ({ filter: { ...filter, hideTests: !filter.hideTests } })),
  toggleHideUncertain: () =>
    set(({ filter }) => ({ filter: { ...filter, hideUncertain: !filter.hideUncertain } })),
  setDirection: (direction) => set(({ filter }) => ({ filter: { ...filter, direction } })),
  showCodebase: (codebaseId) =>
    set((state) => ({
      ...(state.shownCodebaseId !== null &&
        state.shownCodebaseId !== codebaseId &&
        withPath(state, '')),
      shownCodebaseId: codebaseId,
    })),
  resetFilter: () =>
    set(({ pathRevision }) => ({ filter: DEFAULT_FILTER, pathRevision: pathRevision + 1 })),
}))
