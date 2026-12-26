# Story 14.2: Method Signature Detail View

Status: ready-for-dev

## Story

**ID:** 14-2
**Key:** 14-2-method-signature-detail-view
**Title:** Method Signature Detail View
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-A: Class & Method Detail Panel
**Priority:** HIGH

**Depends on:** 14-1 (builds on same NodeDetails refactor pattern)

**As a** developer selecting a method node in the 3D view (by clicking a method room in a class building),
**I want** the detail panel to show the full method signature with all modifiers, parameter count, and return type,
**So that** I can understand the method's contract and navigate to its parent class.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

---

## Context for Implementors

### Files to modify
- `packages/ui/src/features/canvas/NodeDetails.tsx` — add method-specific rendering branch

### Files to create
- `packages/ui/src/features/canvas/components/MethodSignature.tsx`
- `packages/ui/src/features/canvas/components/MethodSignature.test.tsx`

### Data available on a method node

```typescript
// node.type === 'method'
node.metadata.label          // e.g. "MyClass.parseFile" — full path
node.parentId                // class node ID
node.metadata.properties?.visibility    // 'public' | 'protected' | 'private' | undefined
node.metadata.properties?.isStatic      // boolean
node.metadata.properties?.isAsync       // boolean
node.metadata.properties?.isGenerator   // boolean
node.metadata.properties?.isConstructor // boolean
node.metadata.properties?.parameters    // number (COUNT only — names not stored in graph)
node.metadata.properties?.returnType    // string | undefined
```

### Fly-to store action

To navigate to the parent class, call `requestFlyToNode` from the canvas store:

```typescript
const requestFlyToNode = useCanvasStore(s => s.requestFlyToNode)
const selectNode = useCanvasStore(s => s.selectNode)

// Navigate to parent:
selectNode(parentNode.id)
requestFlyToNode(parentNode.id)
// WorkspacePage watches pendingFlyToNodeId and calls flyToNode() automatically
```

---

## Acceptance Criteria

- **AC-1:** When a method node is selected, the panel renders a code-style signature block:
  ```
  [modifier badges]  shortMethodName  (N params)  → ReturnType
  ```
  Using monospace font (`font-mono`), dark background card styling
- **AC-2:** Modifier badges shown as small colored tags (same style as 14-1): `async`, `static`, `gen`, `abstract`
- **AC-3:** Visibility displayed as a colored badge: `pub` / `pro` / `pri` with color from `METHOD_ROOM_COLORS`
- **AC-4:** Constructor: if `isConstructor === true`, show `constructor()` with `#34d399` color; no visibility badge needed
- **AC-5:** If `parameters === 0` or undefined, show `()`. If `parameters > 0`, show `(N params)`. Never show `(0 params)` — use `()` instead
- **AC-6:** If `returnType` is present, show `→ ReturnType`. If absent, omit entirely — do not show `→ void` or `→ undefined`
- **AC-7:** "Parent class" row shown below the signature: the `metadata.label` of the parent node (looked up from `nodes` array via `selectedNode.parentId`). Rendered as a clickable link that calls `selectNode(parentId)` and `requestFlyToNode(parentId)`
- **AC-8:** If `parentId` is not found in `nodes` (edge case), omit the parent row silently
- **AC-9:** Removes the redundant `visibility`, `isStatic`, `isAsync`, `isConstructor`, `parameters` rows from the generic metadata dump for method nodes
- **AC-10:** Co-located unit tests

---

## Tasks

### Task 1: Create MethodSignature component (AC: 1–6)

Create `packages/ui/src/features/canvas/components/MethodSignature.tsx`:

```typescript
import { METHOD_ROOM_COLORS } from '../views/heightUtils'
import type { IVMNode } from '../../../shared/types'

interface MethodSignatureProps {
  method: IVMNode
  parentNode?: IVMNode  // looked up by caller
  onNavigateToParent?: () => void
}

export function MethodSignature({ method, parentNode, onNavigateToParent }: MethodSignatureProps)
```

Signature format string (construct programmatically):
- Short name: `node.metadata.label.split('.').pop() ?? node.id`
- If `isConstructor`: name = `constructor`, use `#34d399`, skip visibility badge
- Params: `parameters > 0 ? `(${parameters} param${parameters === 1 ? '' : 's'})` : '()'`
- Return: `returnType ? ` → ${returnType}` : ''`

### Task 2: Wire parent navigation (AC: 7, 8)

In `NodeDetails.tsx`, when `selectedNode.type === 'method'`:
1. `const parentNode = nodes.find(n => n.id === selectedNode.parentId)`
2. Pass `parentNode` and an `onNavigateToParent` callback to `MethodSignature`
3. `onNavigateToParent` calls `selectNode(parentNode.id)` and `requestFlyToNode(parentNode.id)`

### Task 3: Wire into NodeDetails (AC: 9)

For `selectedNode.type === 'method'`:
- Render `<MethodSignature>` instead of the generic metadata section
- Remove `visibility`, `isStatic`, `isAsync`, `isGenerator`, `isConstructor`, `parameters`, `returnType` from the raw metadata dump

### Task 4: Tests (AC: 10)

`packages/ui/src/features/canvas/components/MethodSignature.test.tsx`:
- Public async method: shows `pub` badge, `async` tag, name, `(2 params)`, `→ string`
- 0-param method: shows `()` not `(0 params)`
- No return type: omits arrow section entirely
- Constructor: shows `constructor`, no visibility badge, green color
- Clicking parent link calls both `selectNode` and `requestFlyToNode`
- Missing `parentNode`: no parent row rendered, no crash
