# Story 14.6: Call Edge Canvas Highlighting

Status: ready-for-dev

## Story

**ID:** 14-6
**Key:** 14-6-call-edge-canvas-highlighting
**Title:** Call Edge Canvas Highlighting
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-B: Call Graph Navigation
**Priority:** HIGH

**Depends on:** 14-4 (edge index in canvas store); 12.5-6 (call edges from callers)

**As a** developer who has selected a method or class node,
**I want** that node's call edges to stand out visually while all other overhead wires dim,
**So that** I can see the node's runtime connections without reading the panel.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

---

## Context for Implementors

### Files to modify
- `packages/ui/src/features/canvas/store.ts` — add `highlightedEdgeIds` state
- `packages/ui/src/features/canvas/components/OverheadWire.tsx` — add highlight prop
- `packages/ui/src/features/canvas/layouts/city/CitySky.tsx` — derive per-wire highlight state

### Current OverheadWire props (OverheadWire.tsx line ~36–47)

```typescript
export interface OverheadWireProps {
  sourcePosition: Position3D
  targetPosition: Position3D
  sourceHeight: number
  targetHeight: number
  edgeType: string
}
```

### Current WIRE_OPACITY constant (OverheadWire.tsx line ~53)

```typescript
const WIRE_OPACITY = 0.7
```

This is used for `LineBasicMaterial.opacity` and `MeshBasicMaterial.opacity`.

### Current CitySky rendering of OverheadWire (CitySky.tsx line ~101–107)

```typescript
<OverheadWire
  sourcePosition={srcPos}
  targetPosition={tgtPos}
  sourceHeight={getNodeRooftopY(srcNode)}
  targetHeight={getNodeRooftopY(tgtNode)}
  edgeType={edge.type}
/>
```

### Current store selectNode (store.ts line ~306)

```typescript
selectNode: (nodeId) => set({ selectedNodeId: nodeId }),
```

This needs to be extended to also update `highlightedEdgeIds`.

### Canvas store reset (store.ts line ~499)

The `reset` action will need `highlightedEdgeIds: new Set()` added.

---

## Acceptance Criteria

- **AC-1:** `highlightedEdgeIds: Set<string>` added to canvas store (default: `new Set()`)
- **AC-2:** When a `method` or `class` node is selected: `highlightedEdgeIds` is populated with the IDs of all `calls` edges for that node (both outgoing and incoming). Uses `getNodeEdges(edgeIndex, nodeId, 'calls')`
- **AC-3:** When a non-method/non-class node is selected, or when selection is cleared (`selectNode(null)`): `highlightedEdgeIds` is cleared to an empty Set
- **AC-4:** `OverheadWire` accepts a new optional `highlightState?: 'highlighted' | 'dimmed' | 'default'` prop (defaults to `'default'`)
  - `'highlighted'`: color `#22d3ee` (cyan-400), opacity 1.0, linewidth unchanged
  - `'dimmed'`: opacity 0.12 (very faint — makes highlighted wires stand out clearly)
  - `'default'`: existing behavior (`WIRE_OPACITY = 0.7`, `getWireColor(edgeType)`)
- **AC-5:** In `CitySky`, when `highlightedEdgeIds.size > 0`: each wire gets `highlighted` if its `edge.id` is in the set, `dimmed` otherwise. When the set is empty: all wires get `default`
- **AC-6:** Highlighting only affects `OverheadWire` (calls/composes lines) — underground pipes, sky edges, and ground shadows are not affected
- **AC-7:** Existing `OverheadWire` tests must still pass — `highlightState` is optional with a default
- **AC-8:** Co-located unit tests for store behavior

---

## Tasks

### Task 1: Add highlightedEdgeIds to canvas store (AC: 1, 3, 8)

In `store.ts`:

1. Add to `CanvasState` interface (near `selectedNodeId`):
   ```typescript
   highlightedEdgeIds: Set<string>
   ```
   No setter needed — it's derived by `selectNode`.

2. Update `selectNode` action:
   ```typescript
   selectNode: (nodeId) =>
     set((state) => {
       if (nodeId === null) {
         return { selectedNodeId: null, highlightedEdgeIds: new Set() }
       }
       const node = state.parseResult?.graph.nodes.find(n => n.id === nodeId)
       if (
         state.edgeIndex &&
         node &&
         (node.type === 'method' || node.type === 'class')
       ) {
         const { outgoing, incoming } = getNodeEdges(state.edgeIndex, nodeId, 'calls')
         const ids = new Set([...outgoing, ...incoming].map(e => e.id))
         return { selectedNodeId: nodeId, highlightedEdgeIds: ids }
       }
       return { selectedNodeId: nodeId, highlightedEdgeIds: new Set() }
     }),
   ```

3. Add to initial state and `reset`:
   ```typescript
   highlightedEdgeIds: new Set<string>(),
   ```

4. Import at top of store.ts:
   ```typescript
   import { getNodeEdges } from './edgeIndex'
   ```

### Task 2: Add highlightState prop to OverheadWire (AC: 4, 7)

In `OverheadWire.tsx`:

1. Add to props interface:
   ```typescript
   highlightState?: 'highlighted' | 'dimmed' | 'default'
   ```

2. Resolve effective opacity and color in the component body (before useMemo):
   ```typescript
   const effectiveOpacity =
     highlightState === 'highlighted' ? 1.0
     : highlightState === 'dimmed' ? 0.12
     : WIRE_OPACITY

   const effectiveColor =
     highlightState === 'highlighted' ? '#22d3ee'
     : getWireColor(edgeType)
   ```

3. Replace `color` and `opacity` references in both `lineObject` and `arrowObject` useMemo blocks to use `effectiveOpacity` and `effectiveColor`

4. Add `highlightState` to both useMemo dependency arrays

### Task 3: Pass highlightState from CitySky (AC: 5, 6)

In `CitySky.tsx`:

1. Read from store:
   ```typescript
   const highlightedEdgeIds = useCanvasStore(s => s.highlightedEdgeIds)
   ```

2. In the `<OverheadWire>` render (inside the v2 branch), derive `highlightState`:
   ```typescript
   const highlightState =
     highlightedEdgeIds.size === 0
       ? 'default'
       : highlightedEdgeIds.has(edge.id)
         ? 'highlighted'
         : 'dimmed'
   ```

3. Pass it:
   ```typescript
   <OverheadWire
     ...existingProps
     highlightState={highlightState}
   />
   ```

### Task 4: Tests (AC: 7, 8)

Canvas store tests (`store.test.ts` or new `store.highlighting.test.ts`):
- `selectNode('methodId')` where node type is `method` and edgeIndex has call edges → `highlightedEdgeIds` has correct IDs
- `selectNode('fileId')` where node type is `file` → `highlightedEdgeIds` is empty
- `selectNode(null)` → `highlightedEdgeIds` is empty
- `selectNode` with null `edgeIndex` → no throw, `highlightedEdgeIds` is empty

`OverheadWire` render tests (add to existing `OverheadWire.test.tsx`):
- `highlightState='highlighted'` → material uses `#22d3ee` and opacity 1.0
- `highlightState='dimmed'` → material uses opacity 0.12
- `highlightState='default'` (or omitted) → existing behavior unchanged

---

## Dev Notes

The `selectNode` action currently uses a simple `set({ selectedNodeId: nodeId })`. After this story, it calls `set((state) => ...)` with a function — this is supported by Zustand. The `getNodeEdges` import in store.ts is safe (no circular dependency — `edgeIndex.ts` does not import from `store.ts`).

The `lineObject` and `arrowObject` useMemo blocks each create a THREE.js material. Both materials need the effective color and opacity. Add both `effectiveOpacity` and `effectiveColor` as dependencies to both useMemo arrays.

Do not change v1 city mode code in CitySky — the highlighting only applies to the v2 `<OverheadWire>` branch.
