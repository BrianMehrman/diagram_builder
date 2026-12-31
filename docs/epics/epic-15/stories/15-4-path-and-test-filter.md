# Story 15.4: Filter by Path, and Hide Test Files

Status: not-started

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

- [ ] **AC-1:** With `packages/api` in the field, only edges with at least one end below a path that contains `packages/api` are drawn
- [ ] **AC-2:** The text is compared with the path **inside** the repository. The name of a folder above the root never matches
- [ ] **AC-3:** "Hide test files" hides every edge with an end in a test file. The buildings of the test files stay
- [ ] **AC-4:** `isTestPath` is true for `src/a.test.ts`, `src/a.spec.tsx`, `src/__tests__/a.ts`, `tests/e2e/a.ts`, `pkg/a_test.go`, `test_a.py`, and false for `src/latest.ts`, `src/contest/a.ts`, `src/testing.ts`
- [ ] **AC-5:** Both parts work together with the kinds and the direction: an edge must pass all of them
- [ ] **AC-6:** Typing in the field changes the city once, 150 ms after the last key. The buildings do not draw again
- [ ] **AC-7:** Opening another codebase or workspace clears the path. The other parts of the filter stay
- [ ] **AC-8:** A text that matches nothing hides all connections, and the panel says "No connection touches this path"
- [ ] **AC-9:** Both skins: a test in `skinEdgeFilter.test.tsx` runs for each skin

---

## Tasks

Each task starts with the failing test.

### [ ] Task 1: `isTestPath` and the path rule (AC: 1–5)
Table tests. Use a root path that itself contains the text of the filter, for AC-2.

### [ ] Task 2: The controls (AC: 6, 8)
Component test with fake timers.

### [ ] Task 3: Another codebase (AC: 7)
`WorkspacePage.integration.test.tsx`: set a path, click another codebase, the path is empty. Set a path before the first load, it is still there after it. Clear it where `shownRef` gets a different codebase id, and in the `switching` branch.

### [ ] Task 4: Both skins (AC: 9)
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

_Empty until the story is built._
