# Story 13.18: Interface Edges and Edges Inside a Folder

Status: review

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
- [x] `useCityFiltering` lets `implements` through
- [x] Take the folder of a file from the layout's `districts`, not from the Module groups, which no real import has
- [x] Keep the edges of the selected node

### Task 2: Verify (AC: 1, 4, 6)
- [x] Conformance suite, unit tests with a graph from the parser, browser test, all checks

---

## Dev Notes

- Code: `layouts/city/useCityFiltering.ts`, `skins/skinConformance.test.tsx`.
- `CitySky` and `CityUnderground` both filter `visibleEdges` again for the selection.

## Dev Agent Record

### Completion Notes (2026-12-26)

- `useCityFiltering` takes the folder of every file, and of everything on its plot, from the layout's `districts`. It used the Module groups before, which no real import has, so no edge was ever left out.
- `implements` edges are drawn (violet pipes). The inheritance switch hides them, as it does `extends`.
- A selected node keeps its edges inside the folder, both pipes and wires.
- A function that calls itself has no line: there is nothing to draw it to.
- Removed: `districtGroups`, which only its own tests still used. `edgesByTier` and the group focus of `useCityLayout` were not touched.

**Edges in this repository** (parser output, only edges with both ends in the city; calls are counted before the API merges repeated ones):

| Package | Imports, drawn of all | Calls | `extends` | `implements` |
| --- | --- | --- | --- | --- |
| core | 11 of 14 | 83 of 856 | 0 of 6 | 0 of 7 |
| api | 230 of 338 | 492 of 1,379 | 0 of 14 | - |
| parser | 80 of 177 | 176 of 1,367 | 0 of 4 | - |
| ui | 244 of 527 | 362 of 3,329 | 4 of 10 | 5 of 5 |

In `core` every interface is implemented in its own folder, so those edges show only for a selected node.

**Drawing `packages/ui` with U on:** 6 draw calls more than with U off. 100 ms per frame off and 136 ms on, software rendering; in 13-20 it was 136 and 235 ms. The machine was less busy this time, so compare only the difference between off and on: 36 ms instead of 99.

**Checks:** type-check, lint, format, build; unit tests ui 2,327, parser 664, api 603, core 477, cli 65; 114 Chromium tests. The new browser test imports a real folder. It fails when folders are ignored, and also when `implements` is left out.

### File List

New: `tests/e2e/folder-edges.spec.ts`
Changed: `useCityFiltering.ts` and its test, `CityBlocks.tsx`, `CitySky.tsx`, `CityAtmosphere.tsx`, `CityUnderground.tsx`, `CityView.edges.test.tsx`, `skins/skinConformance.test.tsx`

### Deployment

Only the UI changes. No settings, no data, no order. `implements` edges need an import made with 13-19 or later.

---

## Dependencies
- 13-19 (interfaces in real imports), 13-20 (pipes that can be seen). Before 13-10
