# Story 15.3: Direction of the Selected Node's Connections

Status: done

## Story

**ID:** 15-3
**Key:** 15-3-connection-direction
**Title:** Direction of the Selected Node's Connections
**Epic:** Epic 15 — Edge Filtering and Search
**Phase:** 15-A: Filter
**Priority:** HIGH

**Depends on:** 15-1

**As a** developer who selected something with many connections,
**I want** to see only what it uses, or only what uses it,
**So that** I can read a node with dozens of connections in two steps.

**Spec Reference:** `docs/specs/2026-12-31-epic-15-edge-filtering-search.md`

---

## Context for Implementors

- An edge goes from the user to the used: a call from caller to callee, an import from the importing file to the imported one, `extends` from child to parent.
- `store.ts` in this repository has 66 incoming edges and 9 outgoing ones. With all 75 on screen the 9 cannot be found.
- The focus of the city is the selected node, or the class of a selected method (`useFocusNodeId`, `packages/ui/src/features/canvas/hooks/useFocusNodeId.ts`). The drawn edges have the class as their end, so the direction is read from the **focus**, not from `selectedNodeId`.
- At LOD 4 and closer, edges of other nodes near the camera are drawn too. The direction says nothing about them: they stay.

### Design
- `EdgeFilter` gets `direction: 'both' | 'out' | 'in'`, default `both`. The store gets `setDirection`.
- `passesEdgeFilter(edge, filter, context)`: `context.focusNodeId`. When the edge has the focus as an end: `out` keeps it when the focus is the source, `in` when it is the target. Every other edge passes.
- `useEdgeFilter` reads the focus.

### Files to modify
- `packages/ui/src/features/canvas/edgeFilter.ts`, `edgeFilterStore.ts`, `hooks/useEdgeFilter.ts` and their tests
- `packages/ui/src/features/canvas/components/EdgeTierControls.tsx`: three buttons, "Both", "Uses", "Used by"
- `packages/ui/src/features/canvas/layouts/city/useOverheadEdges.test.ts`
- `packages/ui/src/features/canvas/skins/skinEdgeFilter.test.tsx`

---

## Acceptance Criteria

- [x] **AC-1:** The "Edges" section has a group "Selected node" with Both, Uses, Used by. Exactly one is active (`aria-pressed`); Both at the start
- [x] **AC-2:** "Uses" with a selected node: only the edges that start at it are drawn, overhead and underground. "Used by": only those that end at it
- [x] **AC-3:** With a selected method, the direction is that of its class
- [x] **AC-4:** With no selection the direction changes nothing
- [x] **AC-5:** Edges of other nodes, drawn because the camera is near, stay
- [x] **AC-6:** The direction stays when another node is selected
- [x] **AC-7:** Both skins give the same result: they draw the edges of the same shared hooks

---

## Tasks

Each task starts with the failing test.

### [x] Task 1: The rule (AC: 2, 4, 5)
Table test: an edge out, an edge in and an edge between two others, for each direction, with and without a focus.

### [x] Task 2: The hook (AC: 2, 3)
In `useOverheadEdges.test.ts` with `callHighlightFixtures`: select `Single`; "Uses" leaves `Single → Remote`, "Used by" leaves `Trio → Single`. The same for the method `Single.only`. Use LOD 2, so that no other edges are drawn.

### [x] Task 3: The buttons (AC: 1, 6)
Component test in `packages/ui/src/features/panels/RightPanel.controls.test.tsx`.

### [x] Task 4: Both skins (AC: 7)

---

## Decisions

None open.

---

## Dev Notes

- A pair of classes that call each other has two drawn edges, one per direction. Each is judged by itself.
- The lists in the detail panel do not change. They already have "Calls" and "Called by".

---

## Dev Agent Record

### Completion notes (2026-12-31)

- Tests were written first and failed before the code existed. UI type-check, lint and prettier pass; the UI unit tests pass (243 files, 2948 tests). The browser journeys and Neo4j tests were not run.
- `FilterContext` has an optional `focusNodeId`. Only `useEdgeFilter` adds it, to a copy of the cached context, so the counts ignore the direction and do not change with the selection.
- `useEdgeFilter` reads the focus only while the direction is not `both`; else its function does not change with the selection.
- The buttons are in their own file, `DirectionButtons.tsx`.

### After the review of the epic (2026-12-31)

- The chip names the direction that is set ("Uses only", "Used by only"): the counts leave it out, so they did not say that a filter was on.
- `DIRECTION_LABELS` in `edgeFilter.ts` gives the buttons and the chip the same words.

### File list

All under `packages/ui/src/features/`.

- New: `canvas/components/DirectionButtons.tsx`
- Changed: `canvas/edgeFilter.ts` and `.test.ts`, `canvas/edgeFilterStore.ts` and `.test.ts`, `canvas/hooks/useEdgeFilter.ts`, `canvas/components/EdgeTierControls.tsx`, `canvas/components/EdgeFilterChip.test.tsx`, `canvas/layouts/city/useOverheadEdges.test.ts`, `canvas/skins/skinEdgeFilter.test.tsx`, `panels/RightPanel.controls.test.tsx`

**After the trim of the tests (2026-12-31):** `skinEdgeFilter.test.tsx` was removed. Both skins
get their edges from `useOverheadEdges` and `useUndergroundEdges`, which share one filter, so the
rule is tested once in `edgeFilter.test.ts` and its connection in `useOverheadEdges.test.ts` and
`CityView.edges.test.tsx`.
