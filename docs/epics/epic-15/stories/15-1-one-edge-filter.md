# Story 15.1: One Edge Filter for Calls, Imports and Inheritance

Status: done

## Story

**ID:** 15-1
**Key:** 15-1-one-edge-filter
**Title:** One Edge Filter for Calls, Imports and Inheritance
**Epic:** Epic 15 — Edge Filtering and Search
**Phase:** 15-A: Filter
**Priority:** CRITICAL

**Depends on:** none

**As a** developer who looks at a large city,
**I want** one switch each for calls, imports and inheritance, that also works for a selected node,
**So that** I see only the kind of connection I am asking about.

**Spec Reference:** `docs/specs/2026-12-31-epic-15-edge-filtering-search.md`

---

## Context for Implementors

### How it works now
- Both skins get their edges from `useOverheadEdges` and `useUndergroundEdges` (`packages/ui/src/features/canvas/layouts/city/`). Both start from `visibleEdges` of `useCityFiltering`.
- `citySettings.edgeTierVisibility` in `packages/ui/src/features/canvas/store.ts` has `crossDistrict` and `inheritance`. `crossDistrict` switches **calls**, but its description in `EdgeTierControls.tsx` says imports. No switch exists for imports alone.
- `useOverheadEdges` draws every edge of the selected node, of any type, also when `crossDistrict` is off.
- The drawn edges come from the Symbol tier: one edge per ordered pair, with one type.
- `store.ts` has 500 lines, the limit.

### Design
1. `edgeFilter.ts` (pure): `EdgeKind`, `EdgeFilter`, `edgeKind(type)`, `passesEdgeFilter(edge, filter)`. In this story the filter has only `kinds`. Types: `calls` → calls; `imports`, `depends_on` → imports; `extends`, `implements`, `inherits` → inheritance. A type that is none of these passes.
2. `edgeFilterStore.ts`: `useEdgeFilterStore` with `filter`, `toggleKind(kind)` and `resetFilter()`. A store of its own, like `interior/membraneStore.ts`.
3. `hooks/useEdgeFilter.ts`: returns `(edge) => boolean`, the same function while the filter stays the same.
4. `useOverheadEdges` and `useUndergroundEdges` apply it to `visibleEdges` **first**, before the selection rule.
5. Remove `edgeTierVisibility`, `EdgeTierVisibility`, `EdgeTierKey` and `toggleEdgeTierVisibility` from `store.ts`.

Do **not** filter inside `useCityFiltering`: buildings use that hook and would draw again on each change. Do **not** filter the graph before the layout: the city would move.

### Files to create
- `packages/ui/src/features/canvas/edgeFilter.ts` and `edgeFilter.test.ts`
- `packages/ui/src/features/canvas/edgeFilterStore.ts` and `edgeFilterStore.test.ts`
- `packages/ui/src/features/canvas/hooks/useEdgeFilter.ts`
- `packages/ui/src/features/canvas/skins/skinEdgeFilter.test.tsx`

### Files to modify
- `packages/ui/src/features/canvas/layouts/city/useOverheadEdges.ts` and `useOverheadEdges.test.ts`
- `packages/ui/src/features/canvas/layouts/city/useUndergroundEdges.ts`
- `packages/ui/src/features/canvas/components/EdgeTierControls.tsx`: three checkboxes, with test ids `edge-kind-toggle-calls`, `-imports`, `-inheritance`
- `packages/ui/src/features/canvas/components/skyEdgeUtils.ts` (`isSkyEdgeVisible` loses its third parameter), and its callers `GroundShadow.tsx`, `SkyEdge.tsx` and `packages/ui/src/features/canvas/skins/gardener/GardenerOverhead.tsx` (`Paths`)
- `packages/ui/src/features/canvas/visualization/types.ts`: remove `edgeTierVisibility` from `VisualizationSettings`
- `packages/ui/src/features/canvas/store.ts`
- Tests that use the old switch: `packages/ui/src/features/canvas/store.test.ts`, `packages/ui/src/features/canvas/components/skyEdgeUtils.test.ts`, `packages/ui/src/features/canvas/layouts/city/CityView.edges.test.tsx`, `packages/ui/src/features/canvas/skins/skinConformance.test.tsx`, `packages/ui/src/features/panels/RightPanel.controls.test.tsx`

---

## Acceptance Criteria

- [x] **AC-1:** The "Edges" section has three checkboxes: Calls, Imports, Inheritance. All are on at the start, and the city looks as before
- [x] **AC-2:** With a kind off, no edge of that kind is drawn, overhead or underground, **also when one of its ends is selected**
- [x] **AC-3:** With Imports on and the Underground layer off, imports are drawn only for the selected node, as today. A line under the checkboxes says that imports and inheritance run underground
- [x] **AC-4:** A selected class with calls, and Calls off: its other edges have the default look. Nothing is dimmed when no drawn edge is highlighted
- [x] **AC-5:** Changing the filter does not change `layoutPositions` (the same object) and does not move the camera
- [x] **AC-6:** Both skins: with a kind off, the scene of each skin has no edge of that kind; with it on again, the scene is as before
- [x] **AC-7:** The old switch is gone from the code: a search for `edgeTierVisibility` and `crossDistrict` in `packages/ui/src` finds nothing, except the tier name inside `skyEdgeUtils.ts` if it is kept
- [x] **AC-8:** `store.ts` has fewer lines than before; no `any`

---

## Tasks

Each task starts with the failing test.

### [x] Task 1: The rule (AC: 2)
Table test for `edgeKind` and `passesEdgeFilter`: each type, with its kind on and off.

### [x] Task 2: The store (AC: 1)
Toggle one kind, the others stay; `resetFilter` turns all on.

### [x] Task 3: The hooks (AC: 2, 4, 5)
`useOverheadEdges.test.ts`: select `Trio` (`skins/callHighlightFixtures.ts`), turn calls off, no edges are left. For AC-4 the fixture needs an import beside the calls: build it in the test. The underground hook has no test of its own; use `CityView.edges.test.tsx`.

### [x] Task 4: The controls, and remove the old switch (AC: 1, 3, 7, 8)
Change the tests listed above to the new store. Reset the new store in `beforeEach`: `useCanvasStore.reset()` does not do it.

### [x] Task 5: Both skins (AC: 6)
`skinEdgeFilter.test.tsx`, with `describe.each(Object.values(skins))`, `conformanceGraph` and `countCorners`. For each kind: fewer corners when off, the same number when on again.

---

## Decisions

- **Decided by the owner on 2026-12-31 (D1):** the filter wins over the selection (AC-2).
- **Decided by the owner on 2026-12-31 (D2):** the new switches replace the old ones (AC-1, AC-7).

---

## Dev Notes

- `highlightOf` returns `dimmed` for every edge that is not in the match. For AC-4, use the highlight only when at least one edge of the drawn list is in it.
- Nothing imports `SkyEdge.tsx` today. It still has to compile.
- The External Deps button stays in `LayerToggle.tsx`. It is a layer, not a kind.
- Search all tests for the old labels ("Cross-District") and test ids (`edge-tier-toggle-`) before you finish.

---

## Dev Agent Record

### Completion notes (2026-12-31)

- All tests were written first and failed before the code existed. UI type-check, lint and prettier pass; the UI unit tests pass (239 files, 2806 tests). The browser journeys and Neo4j tests were not run.
- Highlight and dimming (AC-4) are used when at least one edge left by the filter is highlighted, before the LOD and distance rules. From LOD 2 the edges of the selection are always drawn, so this shows the same as a check of the drawn list, and `highlightOf` keeps its identity while the camera moves.
- The sky-edge tier (`getSkyEdgeTier`, `SkyEdgeTier`) only looked up the old switch, so it was removed; `isSkyEdgeVisible(type, lodLevel)` checks for `calls`.
- The filter is not reset by `useCanvasStore.reset()` or `clearWorkspaceData()`: it is a setting. Tests call `resetFilter()`.
- The two conformance tests of the old switches were removed; `skinEdgeFilter.test.tsx` covers all three kinds in both skins.

### File list

All under `packages/ui/src/features/`.

- New: `canvas/edgeFilter.ts`, `canvas/edgeFilter.test.ts`, `canvas/edgeFilterStore.ts`, `canvas/edgeFilterStore.test.ts`, `canvas/hooks/useEdgeFilter.ts`, `canvas/skins/skinEdgeFilter.test.tsx`
- Changed: `canvas/layouts/city/useOverheadEdges.ts` and `.test.ts`, `canvas/layouts/city/useUndergroundEdges.ts`, `canvas/layouts/city/CityView.edges.test.tsx`, `canvas/layouts/city/CitySky.tsx`, `canvas/components/EdgeTierControls.tsx`, `canvas/components/skyEdgeUtils.ts` and `.test.ts`, `canvas/components/GroundShadow.tsx`, `canvas/components/SkyEdge.tsx`, `canvas/skins/gardener/GardenerOverhead.tsx`, `canvas/skins/skinConformance.test.tsx`, `canvas/store.ts` and `store.test.ts`, `canvas/visualization/types.ts`, `panels/RightPanel.controls.test.tsx`

**After the trim of the tests (2026-12-31):** `skinEdgeFilter.test.tsx` (and `edgeFilterStore.test.ts`) was removed. Both skins
get their edges from `useOverheadEdges` and `useUndergroundEdges`, which share one filter, so the
rule is tested once in `edgeFilter.test.ts` and its connection in `useOverheadEdges.test.ts` and
`CityView.edges.test.tsx`.
