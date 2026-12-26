# Story 14.7: Call Node Navigation (Fly-To)

Status: ready-for-dev

## Story

**ID:** 14-7
**Key:** 14-7-call-node-navigation
**Title:** Call Node Navigation (Fly-To)
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-B: Call Graph Navigation
**Priority:** MEDIUM

**Depends on:** 14-5 (CallRelationships component); 12.5-6 (call edges from callers)

**As a** developer reading the call relationships panel,
**I want** to click a caller or callee entry and have the camera fly to that node,
**So that** I can navigate the call graph spatially — tracing execution paths through the 3D city.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

---

## Context for Implementors

### Files to modify
- `packages/ui/src/features/canvas/components/CallRelationships.tsx` (from Story 14-5)

### No new files needed

This story adds camera flight to the click handlers that Story 14-5 already wires up. If 14-5 already called `requestFlyToNode`, this story is a verification + test task. If 14-5 only called `selectNode`, add `requestFlyToNode`.

### Fly-to mechanism (already in canvas store)

```typescript
// store.ts line ~174–175
pendingFlyToNodeId: string | null
requestFlyToNode: (nodeId: string | null) => void

// store.ts line ~389–390
pendingFlyToNodeId: null,
requestFlyToNode: (nodeId) => set({ pendingFlyToNodeId: nodeId }),
```

`WorkspacePage.tsx` watches `pendingFlyToNodeId` (line ~95–105) and calls `flyToNode(nodeId, layoutPos)` from the `useCameraFlight` hook. The flight happens automatically — the component just needs to call `requestFlyToNode`.

Layout positions are in `store.layoutPositions: Map<string, Position3D>`. `WorkspacePage` guards against missing positions (line ~100: `const layoutPos = useCanvasStore.getState().layoutPositions.get(pendingFlyToNodeId)`). If `layoutPos` is undefined, `flyToNode` is still called but may be a no-op — this is existing behavior and safe.

---

## Acceptance Criteria

- **AC-1:** Clicking a caller/callee entry in `CallRelationships` calls both `selectNode(targetId)` AND `requestFlyToNode(targetId)`
- **AC-2:** The camera smoothly flies to the target node (behavior delegated to `WorkspacePage` + `useCameraFlight` — no new flight logic needed)
- **AC-3:** The target node becomes selected; the panel updates to show ITS callers/callees
- **AC-4:** If the target node has no layout position, no crash — flight silently no-ops (existing WorkspacePage guard handles this)
- **AC-5:** Clicking the parent-class link in `MethodSignature` (Story 14-2) also uses `requestFlyToNode` — verify consistent behavior
- **AC-6:** Co-located tests updated in `CallRelationships.test.tsx`

---

## Tasks

### Task 1: Ensure requestFlyToNode in CallRelationships click handler (AC: 1)

In `CallRelationships.tsx`, the entry click handler should be:

```typescript
const selectNode = useCanvasStore(s => s.selectNode)
const requestFlyToNode = useCanvasStore(s => s.requestFlyToNode)

// In the button onClick:
onClick={() => {
  selectNode(targetNodeId)
  requestFlyToNode(targetNodeId)
}}
```

If Story 14-5 already included this, verify it's correct and move to tests.

### Task 2: Verify MethodSignature parent link (AC: 5)

In `MethodSignature.tsx` (Story 14-2), confirm the `onNavigateToParent` callback calls both `selectNode` and `requestFlyToNode`. If it only calls `selectNode`, add `requestFlyToNode`.

### Task 3: Update tests (AC: 6)

`packages/ui/src/features/canvas/components/CallRelationships.test.tsx`:

Add/update:
- Clicking a "Calls" entry invokes `requestFlyToNode` with the correct target ID
- Clicking a "Called by" entry invokes `requestFlyToNode` with the correct source ID
- Both `selectNode` AND `requestFlyToNode` are called on a single click (not one or the other)

Mock `requestFlyToNode` from `useCanvasStore` alongside the existing `selectNode` mock.

---

## Dev Notes

This story is intentionally small — the mechanism already exists. `requestFlyToNode` sets `pendingFlyToNodeId` in the store, and `WorkspacePage` handles the rest. No new hooks, no new store actions, no new flight logic.

The navigation is stateless: clicking a callee selects it and flies to it. The user can then see ITS callers/callees in the updated panel and click again to continue traversal. No history stack is needed.
