# Story 14.5: Call Relationship Panel Section

Status: ready-for-dev

## Story

**ID:** 14-5
**Key:** 14-5-call-relationship-panel
**Title:** Call Relationship Panel Section
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-B: Call Graph Navigation
**Priority:** HIGH

**Depends on:** 14-4 (edge index in canvas store); 12.5-6 (call edges from callers)

**As a** developer selecting a method or class node,
**I want** the detail panel to show what this node calls and what calls it,
**So that** I can understand the node's role in the call graph without leaving the visualization.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

---

## Context for Implementors

### Files to modify
- `packages/ui/src/features/canvas/NodeDetails.tsx`

### Files to create
- `packages/ui/src/features/canvas/components/CallRelationships.tsx`
- `packages/ui/src/features/canvas/components/CallRelationships.test.tsx`

### Edge index access (from Story 14-4)

```typescript
const edgeIndex = useCanvasStore(s => s.edgeIndex)
// Then:
import { getNodeEdges } from '../edgeIndex'
const { outgoing, incoming } = getNodeEdges(edgeIndex ?? new Map(), nodeId, 'calls')
```

### Resolving node labels from edge targets

Given an edge `e`, `e.source` and `e.target` are node IDs. To get the label, look up the node in the `nodes` prop array passed to `NodeDetails`:

```typescript
const nodeMap = useMemo(
  () => new Map(nodes.map(n => [n.id, n])),
  [nodes]
)
const targetNode = nodeMap.get(edge.target)
const label = targetNode?.metadata.label ?? edge.target  // fallback to raw ID
```

### Short label formatting

Method labels are `"ClassName.methodName"` — show just `methodName` with a dimmed `ClassName.` prefix:
```
ClassName.methodName
```

### Fly-to + select on click

```typescript
const selectNode = useCanvasStore(s => s.selectNode)
const requestFlyToNode = useCanvasStore(s => s.requestFlyToNode)

// On entry click:
selectNode(targetNodeId)
requestFlyToNode(targetNodeId)
```

---

## Acceptance Criteria

- **AC-1:** For `method` and `class` nodes, the panel shows a "Calls (N)" section listing nodes this node calls via `calls` edges (outgoing)
- **AC-2:** A "Called by (N)" section lists nodes that call this node (incoming `calls` edges)
- **AC-3:** Each entry shows: type icon (🔧 for method, 🏛️ for class, ⚡ for function), qualified label (`ClassName.methodName`), truncated if > 40 chars
- **AC-4:** If a section has 0 entries, show "None" in a dimmed style — section header still visible
- **AC-5:** If either section > 5 entries: show first 5, then a "…N more" non-clickable line
- **AC-6:** Each entry is a `<button>` that calls `selectNode(targetId)` and `requestFlyToNode(targetId)` on click
- **AC-7:** Rendered only when `selectedNode.type === 'method' || selectedNode.type === 'class'`
- **AC-8:** Uses `getNodeEdges(edgeIndex, nodeId, 'calls')` — no direct edge array scanning
- **AC-9:** If `edgeIndex` is null (graph not loaded), shows "Calls unavailable" — no crash
- **AC-10:** Co-located unit tests

---

## Tasks

### Task 1: Create CallRelationships component (AC: 1–6, 9)

Create `packages/ui/src/features/canvas/components/CallRelationships.tsx`:

```typescript
import { useMemo } from 'react'
import { useCanvasStore } from '../store'
import { getNodeEdges } from '../edgeIndex'
import type { IVMNode } from '../../../shared/types'

interface CallRelationshipsProps {
  nodeId: string
  nodes: IVMNode[]   // full node array for label lookup
}

export function CallRelationships({ nodeId, nodes }: CallRelationshipsProps)
```

Internal structure:
1. Read `edgeIndex` from store: `useCanvasStore(s => s.edgeIndex)`
2. Build `nodeMap: Map<string, IVMNode>` from `nodes` with `useMemo`
3. Get `{ outgoing, incoming }` via `getNodeEdges(edgeIndex ?? new Map(), nodeId, 'calls')`
4. Render two sections: "Calls (N)" from `outgoing`, "Called by (N)" from `incoming`

Entry rendering helper:
```typescript
function getNodeIcon(type: IVMNode['type']): string {
  if (type === 'method') return '🔧'
  if (type === 'class') return '🏛️'
  if (type === 'function') return '⚡'
  return '❓'
}
```

Label truncation: if label > 40 chars, show `label.slice(0, 37) + '…'`

"N more" line: if entries > 5, after rendering first 5 show:
```tsx
<span className="text-xs text-gray-500 italic pl-4">…{remaining} more</span>
```

### Task 2: Wire into NodeDetails (AC: 7)

In `NodeDetails.tsx`, add before the close button section:
```typescript
{(selectedNode.type === 'method' || selectedNode.type === 'class') && (
  <CallRelationships nodeId={selectedNode.id} nodes={nodes} />
)}
```

### Task 3: Tests (AC: 10)

`packages/ui/src/features/canvas/components/CallRelationships.test.tsx`:

Setup: mock `useCanvasStore` to return a pre-built `edgeIndex`

- Node with 2 outgoing `calls` edges: "Calls (2)" section shows 2 entries with correct labels
- Node with 0 outgoing: "Calls (0)" section shows "None"
- Node with 6 outgoing: shows 5 entries + "…1 more" line
- Clicking entry calls `selectNode` and `requestFlyToNode` with the target node's ID
- `edgeIndex` is null: shows "Calls unavailable"
- `type === 'file'`: component not rendered (tested via NodeDetails)
- Unknown target node ID (not in `nodes`): falls back to raw ID string, no crash
