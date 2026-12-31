# Story 15.2: See and Clear the Filter

Status: not-started

## Story

**ID:** 15-2
**Key:** 15-2-see-and-clear-filter
**Title:** See and Clear the Filter
**Epic:** Epic 15 — Edge Filtering and Search
**Phase:** 15-A: Filter
**Priority:** HIGH

**Depends on:** 15-1

**As a** developer who has switched some connections off,
**I want** to see that a filter is on and how much it hides, and to clear it with one click,
**So that** I never take a filtered city for the whole truth.

**Spec Reference:** `docs/specs/2026-12-31-epic-15-edge-filtering-search.md`

---

## Context for Implementors

- The Tools panel is closed most of the time. A filter that was set there, or that came with a link (15-10), cannot be seen.
- `packages/ui/src/features/navigation/Navigation.tsx` is always on screen, at the top center: the search box, with the breadcrumbs below it.
- The number of connections comes from the Symbol tier: `resolver.getTier(SemanticTier.Symbol)`, with `resolver` from `useCanvasStore`. Do not call `useCityLayout` in a panel: it has effects that belong to the scene.

### Design
1. `edgeCounts(graph, filter)` in `edgeFilter.ts` (pure): for each kind, how many edges there are and how many pass. Leave out types the city never draws, and edges from a node to itself.
2. `isDefaultFilter(filter)` in `edgeFilter.ts`.
3. `components/EdgeFilterChip.tsx`: a button with the text "812 of 5,130 connections · Clear". Shown only in the city layout and only when the filter is not the default.

The number is about the **codebase**, not about the screen: distance and selection decide what is drawn at a given moment. The text must not say "shown".

### Files to create
- `packages/ui/src/features/canvas/components/EdgeFilterChip.tsx` and `EdgeFilterChip.test.tsx`

### Files to modify
- `packages/ui/src/features/canvas/edgeFilter.ts` and `edgeFilter.test.ts`
- `packages/ui/src/features/canvas/components/EdgeTierControls.tsx`: the number after each label, and a "Clear filter" button
- `packages/ui/src/features/navigation/Navigation.tsx`

---

## Acceptance Criteria

- [ ] **AC-1:** Each checkbox shows how many connections of its kind the codebase has, for example "Calls (2,579)"
- [ ] **AC-2:** With the default filter there is no chip and no "Clear filter" button
- [ ] **AC-3:** With any other filter the chip shows how many connections pass, and how many there are
- [ ] **AC-4:** A click on the chip, or on "Clear filter", sets the default filter. The selection and the camera stay
- [ ] **AC-5:** In the Basic 3D layout there is no chip, because the filter does nothing there
- [ ] **AC-6:** With no graph loaded: no chip, no numbers, no crash
- [ ] **AC-7:** The chip is a `<button>` with a name that says what it does ("Clear the connection filter"). A change of the number is announced (`role="status"`)
- [ ] **AC-8:** The counts are worked out again when the graph or the filter changes, not when the camera moves

---

## Tasks

Each task starts with the failing test.

### [ ] Task 1: `edgeCounts` and `isDefaultFilter` (AC: 1, 3)
Two calls, one import, one `exports` edge, one edge from a node to itself: totals 2 and 1. With calls off, 1 of 3 passes.

### [ ] Task 2: The chip (AC: 2–7)
Component test with a small parse result in the store (`toParseResult` in `skins/conformanceFixtures.ts`).

### [ ] Task 3: The panel (AC: 1, 2, 4)
Extend `packages/ui/src/features/panels/RightPanel.controls.test.tsx`.

---

## Decisions

None open. The chip stands under the search box because that place is always visible in both skins.

---

## Dev Notes

- The direction (15-3) depends on the selection. Leave it out of the numbers. It still makes the filter "not the default", so the chip shows.
- Use `toLocaleString()` for the numbers, and do not check the separator in a test.

---

## Dev Agent Record

_Empty until the story is built._
