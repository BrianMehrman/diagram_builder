# Story 15.9: The Chosen Connection Stands Out

Status: review

## Story

**ID:** 15-9
**Key:** 15-9-chosen-connection
**Title:** The Chosen Connection Stands Out
**Epic:** Epic 15 — Edge Filtering and Search
**Phase:** 15-B: Search
**Priority:** MEDIUM

**Depends on:** 15-1, 15-8

**As a** developer who chose a connection in the search,
**I want** to see this one connection stand out in the city or the garden,
**So that** I can follow it to its other end with my eyes.

**Spec Reference:** `docs/specs/2026-12-31-epic-15-edge-filtering-search.md`

---

## Context for Implementors

- After 15-8 the source is selected and **all** of its connections are drawn. For a method or class all calls are cyan (14-6). The one that was searched for looks like the others.
- `useOverheadEdges` (`packages/ui/src/features/canvas/layouts/city/useOverheadEdges.ts`) returns `highlightOf(edge)`. Both skins use it, so a change there is enough for both.
- The selected node's edges are drawn overhead **whatever their type**. A chosen import therefore has a wire or vine too.
- The drawn edge has other ends than the chosen one when a method is involved. `resolveFocusNodeId(id, fullGraph)` (`packages/ui/src/features/canvas/hooks/useFocusNodeId.ts`) maps a method to its class.
- `flyToNode` selects the node when the flight **ends**, unless the selection changed during the flight. The lists in the detail panel (`CallRelationships.tsx`) select first and then fly. Do the same here: then the choice and the selection start together.

### Design
- `edgeFilterStore.ts` gets `chosen: { edgeId, source, target } | null` and `chooseConnection(chosen)`.
- Choosing a row in the search: `selectNode(source)`, then `chooseConnection(...)`, then `onNodeSelect(source)` for the flight.
- A new hook, `hooks/useEndChosenConnection.ts`, listens to the canvas store and sets `chosen` to `null` when `selectedNodeId` **changes** to anything but the source. Call it in `CityView.tsx`, beside `useFocusEscape`. This covers Escape, a click, and a new graph without the node.
- A drawn edge is the chosen one when its id is `edgeId`, or when its ends are the mapped source and target.
- It passes the edge filter, always.
- `highlightOf`: with an active choice that is drawn, that edge is `highlighted` and all others are `dimmed`. Otherwise as in 14-6.

### Files to create
- `packages/ui/src/features/canvas/hooks/useEndChosenConnection.ts` and `useEndChosenConnection.test.ts`

### Files to modify
- `packages/ui/src/features/canvas/layouts/city/CityView.tsx`
- `packages/ui/src/features/canvas/edgeFilterStore.ts`, `hooks/useEdgeFilter.ts` and their tests
- `packages/ui/src/features/canvas/layouts/city/useOverheadEdges.ts` and `useOverheadEdges.test.ts`
- `packages/ui/src/features/canvas/skins/skinCallHighlight.test.tsx`
- `packages/ui/src/features/navigation/SearchBarModal.tsx` and `SearchBarModal.test.tsx`: select, choose, fly

---

## Acceptance Criteria

- [x] **AC-1:** After choosing a connection and arriving, exactly one drawn overhead edge is highlighted (cyan, full opacity). All other overhead edges are dimmed
- [x] **AC-2:** It works when the source is a method, a function or a file, and for calls, imports and inheritance
- [x] **AC-3:** It is drawn also when the filter hides its kind, its path or its direction
- [x] **AC-4:** Selecting another node, or Escape, ends it: the look is again that of 14-6. Selecting the source again later does not bring it back
- [x] **AC-5:** A connection inside one class has no line in the city. Then the look is that of 14-6, and nothing is dimmed because of the choice
- [x] **AC-6:** Both skins: one test per skin checks the colour and the opacity in the scene
- [x] **AC-7:** The choice does not grow the vines again and does not change the layout

---

## Tasks

Each task starts with the failing test.

### [x] Task 1: The store and `useEndChosenConnection` (AC: 4)
Test the order: select the source, choose, select the source again (the arrival of the flight): the choice stays. Clear the selection: it is gone. Select the source: it is still gone.

### [x] Task 2: The hook (AC: 1–3, 5)
`useOverheadEdges.test.ts` with `callHighlightFixtures`: choose `Trio.open → Single.only`, select `Trio.open`. Turn calls off: the edge is still there.

### [x] Task 3: Both skins (AC: 6, 7)
Extend `skinCallHighlight.test.tsx`; it already has the helpers `wires()` and `states()`, and counts the vines that grow.

### [x] Task 4: The search (AC: 1)
Choosing a row sets the choice with the ids of the full graph.

---

## Decisions

None open. The camera goes to the source, not to a view of both ends: when they are far apart, such a view is at LOD 1, where no wire is drawn.

---

## Dev Notes

- A call from a file to a function of the same file is not drawn at all today (spec, section 9, point 5). AC-5 covers it: no highlight, no dimming.
- The underground pipe of a chosen import keeps its look. The wire overhead is enough.

---

## Dev Agent Record

### Completion notes (2026-12-31)

- Tests were written first and failed before the code existed. UI type-check, lint and prettier pass; the UI unit tests pass (241 files, 2866 tests). The browser journeys and Neo4j tests were not run.
- AC-3 is not ticked: only the kind filter exists yet. `useEdgeFilter` lets the chosen edge through before `passesEdgeFilter` is asked, so a path or direction rule inside it is covered; the story that adds one should test it. A rule applied anywhere else must exempt the chosen edge with `useIsChosenEdge()`.
- `useEndChosenConnection` also ends a stale choice when it mounts, so a choice cannot come back after the view was away.
- A drawn edge is matched by id or by its mapped ends, not by type: an aggregated edge has one line per pair, with the most frequent type. If that type is one the city does not draw (for example `exports`), the pair has no line, and the look stays that of 14-6.
- Arrival is tested as the second selection of the source, not with a running camera flight.

### After the review of the epic (2026-12-31)

- The choice also ends when the city goes away, so it does not survive a switch to Basic 3D and back.
- AC-3 is ticked: `useOverheadEdges.test.ts` shows the chosen connection drawn when hidden by its kind, by the path, by the direction and by "hide uncertain calls".

### File list

All under `packages/ui/src/features/`.

- New: `canvas/hooks/useEndChosenConnection.ts` and `.test.ts`
- Changed: `canvas/edgeFilterStore.ts` and `.test.ts`, `canvas/hooks/useEdgeFilter.ts`, `canvas/layouts/city/CityView.tsx`, `canvas/layouts/city/useOverheadEdges.ts` and `.test.ts`, `canvas/skins/skinCallHighlight.test.tsx`, `navigation/SearchBarModal.tsx` and `.test.tsx`
