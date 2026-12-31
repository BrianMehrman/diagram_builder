# Story 15.10: The Filter in Links and Viewpoints

Status: review

## Story

**ID:** 15-10
**Key:** 15-10-share-filter
**Title:** The Filter in Links and Viewpoints
**Epic:** Epic 15 — Edge Filtering and Search
**Phase:** 15-C: Share
**Priority:** MEDIUM

**Depends on:** 15-1, 15-3, 15-4, 15-5

**As a** developer who found a useful view,
**I want** the filter to be in the link and in a saved viewpoint,
**So that** a colleague who opens it sees the same connections.

**Spec Reference:** `docs/specs/2026-12-31-epic-15-edge-filtering-search.md`

---

## Context for Implementors

- `packages/ui/src/shared/hooks/useCanvasUrlSync.ts` reads the URL once, when the page opens, and writes it 500 ms after a change of the canvas store. It listens to `useCanvasStore` only and builds the parameters from nothing: a parameter it does not know is dropped.
- `generateViewpointLink` in `packages/ui/src/shared/hooks/useGlobalKeyboardShortcuts.ts` (⌘⇧S) builds its own parameters.
- Viewpoints are kept in memory (`packages/ui/src/features/viewpoints/store.ts`); the UI does not send them to the API. `shareLink.ts` in the same folder puts one into a link and checks **everything** when it reads one.
- `filters.edgeTypes` exists in the types and is checked, but nothing writes or applies it. It cannot hold a direction or a path. Leave it as it is.
- **Bug to fix here:** `ViewpointCreator.tsx` saves the current level, which can be 5. `shareLink.ts` has `MAX_LOD = 4`. A viewpoint saved close to a building makes a link that is refused as damaged. `shareLink.test.ts` lists 5 as a wrong value; that is the old scale.

### Design
- `packages/ui/src/features/canvas/edgeFilterParams.ts` (pure): `writeFilterParams(params, filter)` and `readFilterParams(params)`.
  - `hide`: a list of `calls`, `imports`, `inheritance`, `tests`, `uncertain`. `dir`: `out` or `in`. `touch`: the path, at most 200 characters.
  - Only what is not the default is written. Unknown or wrong values are ignored, and the rest is used.
- `readEdgeFilter(value: unknown): EdgeFilter | null` in the same file checks a filter from a viewpoint link.
- `useCanvasUrlSync` reads and writes the filter, and listens to `useEdgeFilterStore` too. `generateViewpointLink` uses the same function.
- A viewpoint gets an optional field `filters.edges`, an `EdgeFilter`. Saving writes it, always. Applying it, or opening its link, sets the filter. A viewpoint without the field leaves the filter as it is.

### Files to create
- `packages/ui/src/features/canvas/edgeFilterParams.ts` and `edgeFilterParams.test.ts`

### Files to modify
- `packages/ui/src/shared/hooks/useCanvasUrlSync.ts` and `useCanvasUrlSync.test.ts`
- `packages/ui/src/shared/hooks/useGlobalKeyboardShortcuts.ts` and its test
- `packages/ui/src/shared/types/workspace.ts` (`Viewpoint`), `packages/ui/src/features/viewpoints/store.ts` (`CreateViewpointData`)
- In `packages/ui/src/features/viewpoints/`: `shareLink.ts`, `ViewpointCreator.tsx`, `ViewpointList.tsx`, `useSharedViewpointLink.ts` and their tests
- `packages/ui/src/features/canvas/edgeFilterStore.ts`: `setFilter(filter)`

---

## Acceptance Criteria

- [x] **AC-1:** A change of the filter is in the URL after 500 ms. Loading that URL gives the same filter
- [x] **AC-2:** With the default filter the URL has none of the new parameters, so links look as they do today
- [x] **AC-3:** The link of ⌘⇧S has the filter
- [x] **AC-4:** A wrong value in the URL (`hide=foo`, `dir=up`, a `touch` that is too long) is ignored without an error. The good parts are used
- [x] **AC-5:** A saved viewpoint brings its filter back when it is applied, and when its link is opened
- [x] **AC-6:** An older viewpoint link, without the field, still opens and does not change the filter
- [x] **AC-7:** A viewpoint link with a wrong `filters.edges` is refused, as with every other wrong part of such a link
- [x] **AC-8:** A viewpoint saved at LOD 5 makes a link that opens. Level 6 is refused
- [x] **AC-9:** The path from a URL is still there after the codebase has loaded (see 15-4, AC-7)
- [x] **AC-10:** The filter is not written to `localStorage`

---

## Tasks

Each task starts with the failing test.

### [x] Task 1: The codec (AC: 2, 4)
Every filter written and read again is the same. Paths with spaces, `&`, `#` and letters outside ASCII.

### [x] Task 2: The URL and ⌘⇧S (AC: 1–4, 9, 10)

### [x] Task 3: LOD 5 in links (AC: 8)
In `shareLink.test.ts`, 5 is accepted and 6 is refused.

### [x] Task 4: Viewpoints (AC: 5–7)

---

## Decisions

- **Open, owner (D5):** the filter is not remembered in the browser. Recommended: yes, not remembered. AC-10 assumes it.

---

## Dev Notes

- The path goes into the page as text only, never as HTML and never into a regular expression.
- If a filter story (15-3, 15-4 or 15-5) is dropped, leave its parameter out of the codec, and out of the dependencies.
- If viewpoints are stored through the API one day, `graphFiltersSchema` in `packages/api/src/validation/viewpoint-schemas.ts` must accept `edges`. Zod removes unknown fields without an error.
- The selected node is written to the ⌘⇧S link (`node`), but nothing reads it (spec, section 9, point 3). So "Uses" and "Used by" have no effect for the receiver until something is selected.

---

## Dev Agent Record

### Completion notes (2026-12-31)

- Tests were written first and failed before the code existed. UI type-check, lint and prettier pass; the UI unit tests pass (246 files, 3019 tests). The browser journeys and Neo4j tests were not run.
- D5 as recommended: the filter is in links and viewpoints only, not in `localStorage`.
- The filter store has two ways to set a whole filter. `openLinkedFilter` (URL, viewpoint link) forgets which codebase was shown, so the path stays when the linked codebase loads. `setFilter` (a viewpoint applied in the panel) is for the codebase on screen, so another codebase still clears the path.
- A URL without filter parameters leaves the filter as it is, like a viewpoint without the field.
- `filters.edges` must have all of its parts, with the right types and a path of at most 200 characters; unknown keys are dropped, as elsewhere in a viewpoint link.
- The path text field now takes at most 200 characters, so a typed path always fits into a link.

### File list

All under `packages/ui/src/`.

- New: `features/canvas/edgeFilterParams.ts` and `.test.ts`
- Changed: `features/canvas/edgeFilterStore.ts`, `features/canvas/components/PathFilterField.tsx` and `.test.tsx`, `shared/hooks/useCanvasUrlSync.ts` and `.test.ts`, `shared/hooks/useGlobalKeyboardShortcuts.ts` and `.test.ts`, `shared/types/workspace.ts`, `features/viewpoints/store.ts`, `features/viewpoints/shareLink.ts` and `.test.ts`, `features/viewpoints/useSharedViewpointLink.ts` and `.test.ts`, `features/viewpoints/ViewpointCreator.tsx` and `.test.tsx`, `features/viewpoints/ViewpointList.tsx` and `.test.tsx`, `pages/WorkspacePage.integration.test.tsx`
