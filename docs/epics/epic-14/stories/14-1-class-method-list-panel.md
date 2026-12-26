# Story 14.1: Class Method List in Detail Panel

Status: ready-for-dev

## Story

**ID:** 14-1
**Key:** 14-1-class-method-list-panel
**Title:** Class Method List in Detail Panel
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-A: Class & Method Detail Panel
**Priority:** CRITICAL — Foundation for method-level insight

**As a** developer viewing a 3D city visualization,
**I want** the detail panel for a class node to show its full method list with visibility badges, parameter count, return type, and modifier flags,
**So that** I can read the public API surface of a class without opening the source file.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

---

## Context for Implementors

### Files to modify
- `packages/ui/src/features/canvas/NodeDetails.tsx` — add `MethodList` section for class nodes

### Files to create
- `packages/ui/src/features/canvas/components/MethodList.tsx`
- `packages/ui/src/features/canvas/components/MethodList.test.tsx`
- `packages/ui/src/features/canvas/components/NodeDetails.test.tsx` (update existing test file)

### Data available on a class node's method children (IVMNode type === 'method')

Method nodes are separate graph nodes of type `'method'` with `parentId` pointing to the class. The available metadata is:

```typescript
node.metadata.label        // e.g. "MyClass.myMethod" — split on '.' to get short name
node.metadata.properties?.visibility   // 'public' | 'protected' | 'private' | undefined
node.metadata.properties?.isStatic     // boolean
node.metadata.properties?.isAsync      // boolean
node.metadata.properties?.isGenerator  // boolean
node.metadata.properties?.isConstructor // boolean
node.metadata.properties?.parameters   // number (COUNT only — names not in graph)
node.metadata.properties?.returnType   // string | undefined (e.g. 'Promise<ParseResult>')
```

**Important:** `parameters` is a count (`number`), not an array of names. Do NOT show parameter names — only show `(N params)` or `()` if 0.

### How to get method nodes for a class

Methods are passed as `IVMNode[]` from the parent `nodes` array — find nodes where `node.type === 'method' && node.parentId === selectedNode.id`.

### Existing color constants

`METHOD_ROOM_COLORS` in `packages/ui/src/features/canvas/views/heightUtils.ts`:
```typescript
export const METHOD_ROOM_COLORS = {
  public: '#60a5fa',
  protected: '#f59e0b',
  private: '#6b7280',
  constructor: '#34d399',
  static: '#a78bfa',
  default: '#60a5fa',
} as const
```

Use these until Story 14-8 creates `visibilityPalette.ts`. After 14-8 merges, refactor to import from there.

### NodeDetails component signature (do not change props)

```typescript
// packages/ui/src/features/canvas/NodeDetails.tsx
interface NodeDetailsProps {
  nodes: IVMNode[]
  className?: string
}
```

The component reads `selectedNodeId` from `useCanvasStore`. The `nodes` prop contains the full node array — filter it to find methods.

---

## Acceptance Criteria

- **AC-1:** When a class node is selected, the panel shows a "Methods (N)" section where N is the count of method children
- **AC-2:** Each method entry displays on one line: visibility dot (colored), short method name, parameter count, return type arrow
  - Format: `● methodName  (2 params)  → ReturnType`
  - If 0 params: omit the params part entirely — do NOT show `(0 params)`
  - If no returnType: omit the arrow — do NOT show `→ undefined`
- **AC-3:** Visibility dot color: public=`#60a5fa`, protected=`#f59e0b`, private=`#6b7280`, constructor=`#34d399`, unknown=`#6b7280`
- **AC-4:** Modifier badges shown as small tags after the method name: `async`, `static`, `gen` (for isGenerator). Constructor methods show `ctor` tag instead of name
- **AC-5:** Methods are listed in visibility order: public first (bottom of class = most accessible), then protected, then private — matching `sortMethodsByVisibility` from `packages/ui/src/features/canvas/views/methodUtils.ts`
- **AC-6:** If the selected class has no method children in the `nodes` array, show "No methods" text — no crash
- **AC-7:** The methods list is scrollable with `max-h-48 overflow-y-auto` if > 6 entries
- **AC-8:** Remove the raw `methodCount` row from the NodeDetails generic metadata dump for class nodes — the new MethodList replaces it
- **AC-9:** Co-located unit tests (see Tasks)

---

## Tasks

### Task 1: Create MethodList component (AC: 1–7)

Create `packages/ui/src/features/canvas/components/MethodList.tsx`:

```typescript
import { sortMethodsByVisibility } from '../views/methodUtils'
import { METHOD_ROOM_COLORS } from '../views/heightUtils'
import type { IVMNode } from '../../../shared/types'

interface MethodListProps {
  methods: IVMNode[]
}

export function MethodList({ methods }: MethodListProps)
```

Implementation notes:
- Sort methods using `sortMethodsByVisibility(methods)` from `views/methodUtils.ts`
- Short name: `node.metadata.label.split('.').pop() ?? node.id`
- Visibility color: look up `METHOD_ROOM_COLORS[vis ?? 'default']`
- Constructor: if `isConstructor === true`, show name as `constructor` with `#34d399` color regardless of `visibility` field
- Param display: `paramCount > 0 ? `(${paramCount} param${paramCount === 1 ? '' : 's'})` : ''`
- Empty state: `<p className="text-xs text-gray-500 italic">No methods</p>`

### Task 2: Wire into NodeDetails (AC: 1, 7, 8)

In `NodeDetails.tsx`:
1. Find method children: `const methods = nodes.filter(n => n.type === 'method' && n.parentId === selectedNode.id)`
2. For class nodes (`selectedNode.type === 'class'`), render `<MethodList methods={methods} />` inside a `max-h-48 overflow-y-auto` wrapper
3. Remove the `methodCount` row from the generic metadata dump section when type is `'class'`
4. Remove the `methods` key from the raw metadata dump section (it was being JSON-stringified)

### Task 3: Tests (AC: 9)

`packages/ui/src/features/canvas/components/MethodList.test.tsx`:
- Renders the correct method count in section header
- Renders public method with blue dot, name, param count, return type
- Omits param display for 0-param method
- Omits return type arrow when `returnType` is undefined
- Renders constructor with `#34d399` color and `ctor` tag
- Renders `async` badge when `isAsync === true`
- Renders `static` badge when `isStatic === true`
- Renders empty state when `methods` array is empty
- Sort order: public appears before private in rendered list

---

## Dev Notes

Do not add a `graph` prop to `NodeDetails` — it already receives the full `nodes` array which contains all method nodes. Methods are identified by `node.type === 'method' && node.parentId === selectedClassNode.id`.

The raw metadata dump at the bottom of NodeDetails currently JSON-stringifies all metadata keys. For class nodes, `methods` key contains the full array and will produce a huge wall of JSON. Suppress it for class nodes once MethodList is wired in.
