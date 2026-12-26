# Story 14.4: Edge Index Utility

Status: ready-for-dev

## Story

**ID:** 14-4
**Key:** 14-4-edge-index-utility
**Title:** Edge Index Utility
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-B: Call Graph Navigation
**Priority:** CRITICAL — Prerequisite for 14-5, 14-6, 14-7

**Depends on:** 12.5-6 (call edges are only complete once callers are resolved)

**As a** developer building call graph features,
**I want** an efficient lookup structure that maps any node ID to its outgoing and incoming edges by type,
**So that** call relationship queries are O(1) and don't re-scan the full edge array on every render.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

---

## Context for Implementors

### Files to create
- `packages/ui/src/features/canvas/edgeIndex.ts`
- `packages/ui/src/features/canvas/edgeIndex.test.ts`

### Files to modify
- `packages/ui/src/features/canvas/store.ts`

### IVMEdge type (from `packages/core/src/ivm/types.ts`)

```typescript
interface IVMEdge {
  id: string
  source: string   // source node ID
  target: string   // target node ID
  type: EdgeType   // 'imports' | 'exports' | 'extends' | 'implements' | 'calls' | 'contains' | ...
  lod: LODLevel
  metadata: EdgeMetadata
  style?: EdgeStyle
}
```

### Canvas store — current setParseResult (store.ts line ~494)

```typescript
setParseResult: (result) => set({ parseResult: result, resolver: createViewResolver(result) }),
```

The edge index should be built here and stored alongside `parseResult`.

### Canvas store — current reset action (store.ts line ~499)

The `reset` action sets many fields back to defaults. The new `edgeIndex` field must be added to `reset` too.

---

## Acceptance Criteria

- **AC-1:** `buildEdgeIndex(edges: IVMEdge[]): EdgeIndex` builds the index in a single O(n) pass
- **AC-2:** `getNodeEdges(index: EdgeIndex, nodeId: string, type?: EdgeType): { outgoing: IVMEdge[], incoming: IVMEdge[] }` returns results in O(1)
- **AC-3:** Nodes with no edges return `{ outgoing: [], incoming: [] }` — never throws or returns undefined
- **AC-4:** Optional `type` filter: when provided, only edges of that type are returned
- **AC-5:** `edgeIndex: EdgeIndex | null` added to canvas store state, initialized to `null`
- **AC-6:** `setParseResult` builds the index immediately: `set({ parseResult: result, resolver: ..., edgeIndex: buildEdgeIndex(result.graph.edges) })`
- **AC-7:** `reset` action clears `edgeIndex: null`
- **AC-8:** The utility is exported from `edgeIndex.ts` — not embedded in store.ts
- **AC-9:** Unit tests including an array of 1000+ edges verifying correct lookup counts

---

## Tasks

### Task 1: Create edgeIndex.ts (AC: 1–4, 8)

```typescript
// packages/ui/src/features/canvas/edgeIndex.ts
import type { IVMEdge } from '../../shared/types'
import type { EdgeType } from '../../shared/types'

export type EdgeIndex = Map<string, { outgoing: IVMEdge[]; incoming: IVMEdge[] }>

export function buildEdgeIndex(edges: IVMEdge[]): EdgeIndex {
  const index: EdgeIndex = new Map()

  const getOrCreate = (nodeId: string) => {
    let entry = index.get(nodeId)
    if (!entry) {
      entry = { outgoing: [], incoming: [] }
      index.set(nodeId, entry)
    }
    return entry
  }

  for (const edge of edges) {
    getOrCreate(edge.source).outgoing.push(edge)
    getOrCreate(edge.target).incoming.push(edge)
  }

  return index
}

export function getNodeEdges(
  index: EdgeIndex,
  nodeId: string,
  type?: EdgeType
): { outgoing: IVMEdge[]; incoming: IVMEdge[] } {
  const entry = index.get(nodeId) ?? { outgoing: [], incoming: [] }
  if (!type) return entry
  return {
    outgoing: entry.outgoing.filter(e => e.type === type),
    incoming: entry.incoming.filter(e => e.type === type),
  }
}
```

### Task 2: Add to canvas store (AC: 5, 6, 7)

In `store.ts`:

1. Import at top:
   ```typescript
   import { buildEdgeIndex } from './edgeIndex'
   import type { EdgeIndex } from './edgeIndex'
   ```

2. Add to `CanvasState` interface (after `resolver` line):
   ```typescript
   edgeIndex: EdgeIndex | null
   ```

3. Update `setParseResult`:
   ```typescript
   setParseResult: (result) => set({
     parseResult: result,
     resolver: createViewResolver(result),
     edgeIndex: buildEdgeIndex(result.graph.edges),
   }),
   ```

4. Add to `reset` action (after `parseResult: null`):
   ```typescript
   edgeIndex: null,
   ```

5. Add to `initialState` object (after `resolver`):
   ```typescript
   edgeIndex: null as EdgeIndex | null,
   ```

### Task 3: Tests (AC: 9)

`packages/ui/src/features/canvas/edgeIndex.test.ts`:
- `buildEdgeIndex([])` returns empty Map
- Single edge: source node has 1 outgoing, target has 1 incoming
- 1000 edges with random node IDs: verify total outgoing + incoming counts match 2 * 1000
- `getNodeEdges` for missing node returns `{ outgoing: [], incoming: [] }`
- `getNodeEdges` with `type` filter returns only matching edges
- `getNodeEdges` with no type filter returns all edges for that node
- Edge appears in outgoing of source AND incoming of target (verify same object reference)

---

## Dev Notes

`EdgeIndex` uses `Map` not a plain object — Map is slightly faster for string key lookups at large scale. The `getOrCreate` pattern avoids double-lookups.

Import path for `IVMEdge` and `EdgeType` in `edgeIndex.ts` should be `'../../shared/types'` — same pattern used in other canvas utility files like `undergroundUtils.ts`.

The store's `CanvasState` interface already has `parseResult`, `resolver`, `activeLayout`, `focusedGroupId` grouped together near line 224. Add `edgeIndex` in that same group.
