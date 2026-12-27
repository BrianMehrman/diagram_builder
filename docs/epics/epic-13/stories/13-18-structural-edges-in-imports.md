# Story 13.18: Interface Edges and Edges Inside a Folder

Status: ready-for-dev

## Story

**ID:** 13-18
**Key:** 13-18-structural-edges-in-imports
**Title:** Interface Edges and Edges Inside a Folder
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Between Epic 13-B and 13-C
**Priority:** HIGH - The Gardener skin draws the same edges

**As a** user,
**I want** the city to draw the connections the design names, and only those,
**So that** I see which classes implement an interface, without lines between neighbours that already stand together.

**Spec Reference:** `docs/specs/2026-12-26-deterministic-layout-plan.md` — "Not in this phase", A

**Decided on 2026-12-26 by the owner:** a selected node still shows its edges inside the folder.

---

## Acceptance Criteria

- **AC-1:** `implements` edges are drawn underground, and the inheritance switch hides them. In the skin conformance suite `implements` moves from `it.fails` to the normal list
- **AC-2:** In a graph made by the real parser, an edge between two files of one folder is not drawn, and one between two folders is. The same for calls between functions
- **AC-3:** A selected node shows all its edges, also those inside its folder
- **AC-4:** `edgesByTier` and the group focus of `useCityLayout` are unchanged
- **AC-5:** Edges to external libraries are treated as today
- **AC-6:** All four CI checks and the Chromium tests pass, one of them with a real import

---

## Tasks/Subtasks

### Task 1: Filtering (AC: 1, 2, 3, 5)
- [ ] `useCityFiltering` lets `implements` through
- [ ] Take the folder of a file from the layout's `districts`, not from the Module groups, which no real import has
- [ ] Keep the edges of the selected node

### Task 2: Verify (AC: 1, 4, 6)
- [ ] Conformance suite, unit tests with a graph from the parser, browser test, all checks

---

## Dev Notes

- Code: `layouts/city/useCityFiltering.ts`, `skins/skinConformance.test.tsx`.
- `CitySky` and `CityUnderground` both filter `visibleEdges` again for the selection.

## Dependencies
- 13-19 (interfaces in real imports), 13-20 (pipes that can be seen). Before 13-10
