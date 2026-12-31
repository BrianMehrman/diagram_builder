# Story 15.8: Search for a Connection in ⌘K

Status: review

## Story

**ID:** 15-8
**Key:** 15-8-connection-search
**Title:** Search for a Connection in ⌘K
**Epic:** Epic 15 — Edge Filtering and Search
**Phase:** 15-B: Search
**Priority:** HIGH

**Depends on:** none

**As a** developer with a question like "does the parser call the logger?",
**I want** to type the two ends of a connection and get the connections between them,
**So that** I find it without looking through the city.

**Spec Reference:** `docs/specs/2026-12-31-epic-15-edge-filtering-search.md`

---

## Context for Implementors

- `packages/ui/src/features/navigation/SearchBarModal.tsx` (351 lines) searches nodes with `searchNodes` (`fuzzySearch.ts`). `searchStore.ts` holds `results: IVMNode[]` and the selected index. The arrow keys work on the length of `results`.
- The modal gets `nodes` and `onNodeSelect` from `packages/ui/src/pages/WorkspacePage.tsx`. `onNodeSelect(id, position)` flies to the node; it is selected on arrival.
- The full graph has the connections of methods. `useEdgeIndex()` (`packages/ui/src/features/canvas/hooks/useEdgeIndex.ts`) and `getNodeEdges` (`packages/ui/src/features/canvas/edgeIndex.ts`) give the edges of a node without a scan.
- `getNodeIcon` exists three times: in `packages/ui/src/features/canvas/components/nodeIcon.ts`, `SearchBarModal.tsx` and `SearchBar.tsx`. Use the first one.

### Design
1. `connectionSearch.ts` (pure):
   - `parseConnectionQuery(query)`: `{ from, to }` when the query contains `->` or `→`, otherwise `null`. The first arrow counts. Either side may be empty, not both.
   - `searchConnections(graph, index, query)`: `{ matches, total }`. A node matches a side when its label or its path in the repository (`nodePath`, `packages/ui/src/features/canvas/layout/engines/layoutKeys.ts`) contains the text. Go through the edges of the matching nodes of the side that has text. Types: `calls`, `imports`, `depends_on`, `extends`, `implements`.
   - Order: exact label first, then a label that starts with the text, then the rest; the same rank by label. At most 20 matches; `total` counts all.
2. `searchStore.ts`: a new field `connections`. The arrow keys, Home and End work on the list that is in use. `results` stays as it is.
3. `ConnectionResults.tsx`: the list. A row: icon and label of the source, the type, icon and label of the target, `?` for an uncertain call.
4. Choosing a row calls `onNodeSelect` with the **source**. 15-9 then marks the connection.

### Files to create
- `packages/ui/src/features/navigation/connectionSearch.ts` and `connectionSearch.test.ts`
- `packages/ui/src/features/navigation/ConnectionResults.tsx`

### Files to modify
- `packages/ui/src/features/navigation/searchStore.ts` and `searchStore.test.ts`
- `packages/ui/src/features/navigation/SearchBarModal.tsx` and `SearchBarModal.test.tsx`
- `packages/ui/src/shared/components/KeyboardShortcutsModal.tsx`: one row in the search group for `->`

---

## Acceptance Criteria

- [x] **AC-1:** `runQuery ->` lists what `runQuery` uses. `-> runQuery` lists what uses it. `parser -> logger` lists connections from a match of `parser` to a match of `logger`
- [x] **AC-2:** A side matches a part of a label or of a path in the repository, in upper or lower case. A folder above the root of the repository never matches
- [x] **AC-3:** Each row says the source, the type and the target. An uncertain call has a `?` and the words "matched by name only" for a screen reader
- [x] **AC-4:** At most 20 rows. With more matches a line says "20 of N"
- [x] **AC-5:** `->` alone lists nothing and shows a short help text
- [x] **AC-6:** A query without an arrow works exactly as before: the existing tests of the modal and the store pass unchanged
- [x] **AC-7:** Arrow keys, Home, End, Enter and a click work on connections as on nodes. Enter right after typing takes the first match
- [x] **AC-8:** Choosing a connection closes the window and flies to its source. A source that is a method: the camera goes inside its class, as for a method today
- [x] **AC-9:** The search does not depend on the edge filter
- [x] **AC-10:** The window shows a hint, for example "Tip: a -> b finds connections". `SearchBarModal.tsx` stays under 500 lines

---

## Tasks

Each task starts with the failing test.

### [x] Task 1: `parseConnectionQuery` (AC: 5, 6)
Table test: `a -> b`, `a->`, `->b`, `a → b`, `->`, `a`, `a -> b -> c`.

### [x] Task 2: `searchConnections` (AC: 1, 2, 4)
A graph with methods, a file, an external library and `exports` edges (these must not be found). Order and total. An edge appears once, also when both ends match.

### [x] Task 3: The store (AC: 7)

### [x] Task 4: The window (AC: 3–10)
Component tests in `SearchBarModal.test.tsx`: type, move, choose.

---

## Decisions

- **Open, owner (D8):** `->` in the ⌘K window. Recommended: yes.

---

## Dev Notes

- Names and paths in code do not contain `->`, so no node search is lost.
- The small search box at the top (`SearchBar.tsx`) stays for nodes only.
- Both search boxes share one Fuse index in `fuzzySearch.ts`. This story does not use it.
- A connection inside one class can be found, but it has no line in the city. See 15-9.

---

## Dev Agent Record

### Completion notes
- `searchConnections` returns `{ edge, source, target }` per match, so 15-9 has the edge id and both ends of the chosen row. Nothing is marked yet.
- Ranking: the ranks of the sides that have text are added (exact label 0, start of label 1, other 2), then source label, then target label. A method label is `Class.method`, so a method name alone ranks as "the rest".
- `connections` and `connectionTotal` are new store fields; only one of `results` and `connections` is filled.
- `SearchBarModal.tsx` uses the shared `getNodeIcon`, so interface, enum and namespace nodes now have an icon.
- AC-8: the window passes the source to `onNodeSelect`; going inside the class is the existing flight of `flightPlan.ts`, not changed here.
- Timing on a generated graph of 10 000 nodes and 40 000 calls: at most 23 ms per search.

### After the review of the epic (2026-12-31)

- The row chosen with the arrow keys, Home or End is scrolled into view, for connections and nodes.

### File list
- `packages/ui/src/features/navigation/connectionSearch.ts` (new)
- `packages/ui/src/features/navigation/connectionSearch.test.ts` (new)
- `packages/ui/src/features/navigation/ConnectionResults.tsx` (new)
- `packages/ui/src/features/navigation/searchStore.ts`
- `packages/ui/src/features/navigation/searchStore.test.ts`
- `packages/ui/src/features/navigation/SearchBarModal.tsx`
- `packages/ui/src/features/navigation/SearchBarModal.test.tsx`
- `packages/ui/src/shared/components/KeyboardShortcutsModal.tsx`
