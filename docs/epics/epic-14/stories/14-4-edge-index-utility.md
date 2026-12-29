# Story 14.4: Edge Index Utility

Status: review

## Story

**ID:** 14-4
**Key:** 14-4-edge-index-utility
**Title:** Edge Index Utility
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-B: Call Graph Navigation
**Priority:** CRITICAL — Prerequisite for 14-5, 14-6, 14-7

**Depends on:** 12.5-6 (call edges from callers) — **done**, call edges now start at the function or method that makes the call

**As a** developer building call graph features,
**I want** a lookup that maps any node id to its outgoing and incoming edges by type,
**So that** call queries do not scan the whole edge array on every render.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

> **Rechecked 2026-12-29 (after Epic 13).** What changed since 2026-05-16:
>
> - **The index is not stored in `store.ts`.** The store is exactly 500 lines, the project limit, and the old plan added `edgeIndex` to the state, `initialState` and `reset`. Instead the index is **derived and cached per graph object**, outside the store. Why: the project already does this for data that follows the graph — `classOfMethods` in `hooks/useFocusNodeId.ts`, `methodsByParent` in `interior/methodIndex.ts` and the layout cache in `useCityLayout.ts` all use a `WeakMap` keyed by the graph. It is the simplest design (no state to reset, no stale index when `setParseResult` is called again, no change to `store.ts`).
> - The old plan built the index in `setParseResult`, which now also keeps pointers and the placement; it must not grow.
> - **Which graph:** the full graph, `parseResult.graph`. The graph the city draws is the Symbol tier, whose edges are *aggregated* (ids like `groupA--calls-->groupB`, endpoints are classes or files, never methods). Method-level `calls` edges exist only in the full graph. 14-6 needs this difference; see there.
> - **What `calls` edges look like in real data** (parser `graph-builder.ts`, `call-resolver.ts`, API edge query):
>   - `source`: the nearest enclosing **method** or top-level **function**; the **file** for a call outside any function. It is never a class.
>   - `target`: a **function**, **class** (a `new Foo()` call) or **method**.
>   - One edge per (caller, callee) pair: the storage `MERGE`s on the id `source--calls-->target`, so repeated calls collapse into one edge (`properties` keep the data of one call: `callee`, `line`, `argumentCount`, `uncertain`).
>   - `properties.uncertain === true` means the target was found by name only and may be wrong.
>   - `contains` edges are **not** sent by the API (its edge query lists only `IMPORTS, EXPORTS, EXTENDS, IMPLEMENTS, CALLS, USES, DEPENDS_ON, TYPE_OF, RETURNS, PARAMETER_OF`). Use `parentId` for containment.
> - `EdgeType` is exported from `@diagram-builder/core`, not from `shared/types` (which exports `IVMEdge` but not `EdgeType`).

---

## Context for Implementors

### Files to create
- `packages/ui/src/features/canvas/edgeIndex.ts`
- `packages/ui/src/features/canvas/edgeIndex.test.ts`
- `packages/ui/src/features/canvas/hooks/useEdgeIndex.ts` and `useEdgeIndex.test.ts` — reads `parseResult?.graph` from the store and returns the cached index, or `null` when no graph is loaded

### Files to modify
None. `store.ts` stays as it is.

### Shape

```typescript
import type { EdgeType } from '@diagram-builder/core'
import type { IVMEdge, IVMGraph } from '../../shared/types'

export interface NodeEdges {
  outgoing: IVMEdge[]
  incoming: IVMEdge[]
}
export type EdgeIndex = ReadonlyMap<string, NodeEdges>

export function buildEdgeIndex(edges: readonly IVMEdge[]): EdgeIndex
export function getEdgeIndex(graph: IVMGraph): EdgeIndex          // WeakMap cache, one build per graph object
export function getNodeEdges(index: EdgeIndex, nodeId: string, type?: EdgeType): NodeEdges
```

`getNodeEdges` for an unknown id returns two empty arrays (a shared frozen empty value is fine; callers must not mutate).

---

## Acceptance Criteria

- [x] **AC-1:** `buildEdgeIndex(edges)` builds the index in one pass over the edges
- [x] **AC-2:** `getNodeEdges(index, nodeId, type?)` returns `{ outgoing, incoming }` with one map lookup (plus a filter when `type` is given)
- [x] **AC-3:** A node with no edges gives `{ outgoing: [], incoming: [] }`; never throws, never `undefined`
- [x] **AC-4:** With `type`, only edges of that type are returned, on both sides
- [x] **AC-5:** `getEdgeIndex(graph)` builds once per graph object: the same graph gives the same index (`toBe`), a new graph object gives a new one
- [x] **AC-6:** `useEdgeIndex()` returns `null` when no graph is loaded and the index of `parseResult.graph` otherwise; it does not rebuild when unrelated store state changes
- [x] **AC-7:** `store.ts` is **not** changed and stays at 500 lines or fewer; nothing is added to `reset` or `clearWorkspaceData` (a new graph is a new object, so the cache cannot be stale)
- [x] **AC-8:** The module has no React, Three.js or store import (`edgeIndex.ts`); the hook is the only part that reads the store
- [x] **AC-9:** Both skins use the same index (14-5 for the panel, 14-6 for highlighting); nothing here draws, so no per-skin test is needed
- [x] **AC-10:** Tests next to the source; 1000+ edges case; no `any`

---

## Tasks

Each task starts with the failing test.

### Task 1: edgeIndex.ts (AC: 1–5, 8)
Tests: empty list gives an empty map; one edge gives 1 outgoing for the source and 1 incoming for the target (same object reference in both); 1000+ edges, total outgoing = total incoming = 1000; a missing node; the `type` filter; `getEdgeIndex` caching with `toBe`; two edges with the same pair but different types. Then implement.

### Task 2: useEdgeIndex (AC: 6, 7)
Test with the real store: no graph → `null`; after `setParseResult` → an index that knows an edge of the fixture; changing an unrelated setting does not change the returned object. Fixtures: `skins/conformanceFixtures.ts` (`createGraph`, `toParseResult`, `EDGES`).

---

## Dev Notes

- If a later story wants the index to survive for several graphs at once, `WeakMap` already does it.
- The same pattern with the same justification is used in `interior/methodIndex.ts`; copy its layout.


---

## Dev Agent Record

### Completion Notes (2026-12-29)

- `edgeIndex.ts`: `buildEdgeIndex` (one pass, a `Map`, so ids like `__proto__` and `constructor` are safe), `getEdgeIndex` (`WeakMap` per graph), `getNodeEdges` (one lookup, filter only with `type`). No React, Three.js or store import.
- Beyond the story: `NodeEdges` uses `readonly IVMEdge[]` arrays; the shared empty value for unknown nodes is frozen (object and both arrays), so a caller cannot change it and the type says so. An edge from a node to itself is listed once in `outgoing` and once in `incoming`.
- `hooks/useEdgeIndex.ts`: selects `getEdgeIndex(parseResult.graph)` or `null`; the cache gives the same object across re-renders and unrelated store changes. `store.ts` untouched.
- Tests written first; both files failed first because the modules did not exist. Two test mistakes then fixed (a `ts-expect-error` line that threw at runtime on the frozen array; `reset()` does not clear `parseResult`, so the "cleared" test uses `clearWorkspaceData()`).
- Not tested: a graph whose `edges` array is changed in place after the first `getEdgeIndex` (the cache is per object, as designed, and would be stale); no performance timing.
- Note: `getNodeEdges` with a `type` returns new arrays on each call (not cached).

### File List

- packages/ui/src/features/canvas/edgeIndex.ts (new)
- packages/ui/src/features/canvas/edgeIndex.test.ts (new)
- packages/ui/src/features/canvas/hooks/useEdgeIndex.ts (new)
- packages/ui/src/features/canvas/hooks/useEdgeIndex.test.ts (new)
- docs/epics/epic-14/stories/14-4-edge-index-utility.md (this file)
