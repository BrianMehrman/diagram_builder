# Story 15.1: One Edge Filter for Calls, Imports and Inheritance

Status: not-started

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

- [ ] **AC-1:** The "Edges" section has three checkboxes: Calls, Imports, Inheritance. All are on at the start, and the city looks as before
- [ ] **AC-2:** With a kind off, no edge of that kind is drawn, overhead or underground, **also when one of its ends is selected**
- [ ] **AC-3:** With Imports on and the Underground layer off, imports are drawn only for the selected node, as today. A line under the checkboxes says that imports and inheritance run underground
- [ ] **AC-4:** A selected class with calls, and Calls off: its other edges have the default look. Nothing is dimmed when no drawn edge is highlighted
- [ ] **AC-5:** Changing the filter does not change `layoutPositions` (the same object) and does not move the camera
- [ ] **AC-6:** Both skins: with a kind off, the scene of each skin has no edge of that kind; with it on again, the scene is as before
- [ ] **AC-7:** The old switch is gone from the code: a search for `edgeTierVisibility` and `crossDistrict` in `packages/ui/src` finds nothing, except the tier name inside `skyEdgeUtils.ts` if it is kept
- [ ] **AC-8:** `store.ts` has fewer lines than before; no `any`

---

## Tasks

Each task starts with the failing test.

### [ ] Task 1: The rule (AC: 2)
Table test for `edgeKind` and `passesEdgeFilter`: each type, with its kind on and off.

### [ ] Task 2: The store (AC: 1)
Toggle one kind, the others stay; `resetFilter` turns all on.

### [ ] Task 3: The hooks (AC: 2, 4, 5)
`useOverheadEdges.test.ts`: select `Trio` (`skins/callHighlightFixtures.ts`), turn calls off, no edges are left. For AC-4 the fixture needs an import beside the calls: build it in the test. The underground hook has no test of its own; use `CityView.edges.test.tsx`.

### [ ] Task 4: The controls, and remove the old switch (AC: 1, 3, 7, 8)
Change the tests listed above to the new store. Reset the new store in `beforeEach`: `useCanvasStore.reset()` does not do it.

### [ ] Task 5: Both skins (AC: 6)
`skinEdgeFilter.test.tsx`, with `describe.each(Object.values(skins))`, `conformanceGraph` and `countCorners`. For each kind: fewer corners when off, the same number when on again.

---

## Decisions

- **Open, owner (D1):** the filter wins over the selection. Recommended: yes. AC-2 assumes it.
- **Open, owner (D2):** the new switches replace the old ones. Recommended: yes. AC-1 and AC-7 assume it.

---

## Dev Notes

- `highlightOf` returns `dimmed` for every edge that is not in the match. For AC-4, use the highlight only when at least one edge of the drawn list is in it.
- Nothing imports `SkyEdge.tsx` today. It still has to compile.
- The External Deps button stays in `LayerToggle.tsx`. It is a layer, not a kind.
- Search all tests for the old labels ("Cross-District") and test ids (`edge-tier-toggle-`) before you finish.

---

## Dev Agent Record

_Empty until the story is built._
