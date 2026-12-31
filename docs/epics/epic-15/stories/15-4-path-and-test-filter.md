# Story 15.4: Filter by Path, and Hide Test Files

Status: done

## Story

**ID:** 15-4
**Key:** 15-4-path-and-test-filter
**Title:** Filter by Path, and Hide Test Files
**Epic:** Epic 15 — Edge Filtering and Search
**Phase:** 15-A: Filter
**Priority:** HIGH

**Depends on:** 15-1

**As a** developer who works on one part of a large repository,
**I want** to keep only the connections that touch a folder or file, and to leave out test files,
**So that** I see how my part is connected and nothing else.

**Spec Reference:** `docs/specs/2026-12-31-epic-15-edge-filtering-search.md`

---

## Context for Implementors

- In this repository 2,571 of 5,130 connections have a test file at one end (spec, section 1).
- `metadata.path` is set on every node by the parser and returned by the API. It is an **absolute** path of the machine that did the import. Use `nodePath(node, rootPath)` from `packages/ui/src/features/canvas/layout/engines/layoutKeys.ts`, which gives the path below the root of the repository. `rootPath` is in `graph.metadata`.
- An external library has its name as its path (`react`), so the path filter finds it too.
- No function that knows a test file exists in the UI.

### Design
- `EdgeFilter` gets `path: string` (default `''`) and `hideTests: boolean` (default `false`).
- `isTestPath(path)` in `edgeFilter.ts`: `.test.` or `.spec.` before the extension; a folder `__tests__`, `test` or `tests`; `test_*.py`, `*_test.py`, `*_test.go`.
- `path`: the edge passes when the relative path of **at least one** end contains the text. Upper and lower case are the same. Spaces at both ends of the text are ignored.
- `hideTests`: the edge is hidden when **either** end is in a test file.
- The relative paths are looked up in a map from node id to path, made once per graph (`WeakMap`, as in `edgeIndex.ts`).
- The text field waits 150 ms (`useDebounce`, `packages/ui/src/shared/hooks/useDebounce.ts`) before it writes to the store.
- The path belongs to one codebase. `WorkspacePage.tsx` clears it when **another** codebase or workspace is opened. The first load keeps it: it may come from the URL (15-10).

### Files to modify
- `packages/ui/src/features/canvas/edgeFilter.ts`, `edgeFilterStore.ts`, `hooks/useEdgeFilter.ts` and their tests
- `packages/ui/src/features/canvas/components/EdgeTierControls.tsx`: the text field and the checkbox "Hide test files"
- `packages/ui/src/pages/WorkspacePage.tsx` and `WorkspacePage.integration.test.tsx`
- `packages/ui/src/features/canvas/skins/skinEdgeFilter.test.tsx`

---

## Acceptance Criteria

- [x] **AC-1:** With `packages/api` in the field, only edges with at least one end below a path that contains `packages/api` are drawn
- [x] **AC-2:** The text is compared with the path **inside** the repository. The name of a folder above the root never matches
- [x] **AC-3:** "Hide test files" hides every edge with an end in a test file. The buildings of the test files stay
- [x] **AC-4:** `isTestPath` is true for `src/a.test.ts`, `src/a.spec.tsx`, `src/__tests__/a.ts`, `tests/e2e/a.ts`, `pkg/a_test.go`, `test_a.py`, and false for `src/latest.ts`, `src/contest/a.ts`, `src/testing.ts`
- [x] **AC-5:** Both parts work together with the kinds and the direction: an edge must pass all of them
- [x] **AC-6:** Typing in the field changes the city once, 150 ms after the last key. The buildings do not draw again
- [x] **AC-7:** Opening another codebase or workspace clears the path. The other parts of the filter stay
- [x] **AC-8:** A text that matches nothing hides all connections, and the panel says "No connection touches this path"
- [x] **AC-9:** Both skins: they draw the edges of the same shared hooks

---

## Tasks

Each task starts with the failing test.

### [x] Task 1: `isTestPath` and the path rule (AC: 1–5)
Table tests. Use a root path that itself contains the text of the filter, for AC-2.

### [x] Task 2: The controls (AC: 6, 8)
Component test with fake timers.

### [x] Task 3: Another codebase (AC: 7)
`WorkspacePage.integration.test.tsx`: set a path, click another codebase, the path is empty. Set a path before the first load, it is still there after it. Clear it where `shownRef` gets a different codebase id, and in the `switching` branch.

### [x] Task 4: Both skins (AC: 9)
In `conformanceGraph` the path `src/beta` keeps the edges from `alpha` to `beta` and hides the import of `lodash`. Compare the corners of the underground layer. For the test files, rename a file of the graph to `b.test.ts` in the test.

---

## Decisions

- **Open, owner (D3):** one end is enough. Recommended: yes.
- **Open, owner (D4):** test files are shown at the start. Recommended: yes.

---

## Dev Notes

- No pattern language (`*`, regular expressions) in this story. A part of the path is enough for "this folder" and "this file".
- `WorkspacePage.tsx` has 446 lines. Keep the change to a few lines.
- If 15-2 is done, the chip and the numbers must follow the new parts: `edgeCounts` needs the paths too.

---

## Dev Agent Record

### Completion notes (2026-12-31)

- Tests were written first and failed before the code existed. UI type-check, lint and prettier pass; the UI unit tests pass (243 files, 2930 tests). The browser journeys and Neo4j tests were not run.
- `passesEdgeFilter(edge, filter, context)` takes a `FilterContext` (now only `paths`), built once per graph by `filterContext`. The city and the counts both get it from `useFilterContext`; `useEdgeFilter` now takes the graph.
- Checked with real parser output of `packages/ui`: the Symbol tier has `metadata.rootPath` and an absolute path on every node; external libraries have their name.
- The text field has its own 150 ms timer instead of `useDebounce`: a setting of the path from outside (`pathRevision`) must cancel a text that still waits, also when the path does not change.
- "Another codebase" is remembered in the filter store (`showCodebase`), not only in the page's `shownRef`, so that leaving the page and opening another codebase clears the path too.
- "No connection touches this path" is about the path alone; it does not show when another part of the filter hides what the path touches.
- A path of spaces only counts as no filter.

### File list

All under `packages/ui/src/`.

- New: `features/canvas/components/PathFilterField.tsx` and `.test.tsx`
- Changed: `features/canvas/edgeFilter.ts` and `.test.ts`, `features/canvas/edgeFilterStore.ts` and `.test.ts`, `features/canvas/hooks/useEdgeFilter.ts`, `features/canvas/hooks/useEdgeCounts.ts`, `features/canvas/layouts/city/useOverheadEdges.ts` and `.test.ts`, `features/canvas/layouts/city/useUndergroundEdges.ts`, `features/canvas/components/EdgeTierControls.tsx`, `features/canvas/components/EdgeFilterChip.test.tsx`, `features/canvas/skins/skinEdgeFilter.test.tsx`, `pages/WorkspacePage.tsx`, `pages/WorkspacePage.integration.test.tsx`

**After the trim of the tests (2026-12-31):** `skinEdgeFilter.test.tsx` was removed. Both skins
get their edges from `useOverheadEdges` and `useUndergroundEdges`, which share one filter, so the
rule is tested once in `edgeFilter.test.ts` and its connection in `useOverheadEdges.test.ts` and
`CityView.edges.test.tsx`.
