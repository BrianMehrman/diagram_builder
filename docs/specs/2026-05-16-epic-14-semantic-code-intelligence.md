# Epic 14: Semantic Code Intelligence — Signatures, Call Paths & Visibility Encoding

> **Status:** Draft
> **Date:** 2026-05-16
> **Author:** Brian / Sage (Principal Engineer review)

---

## 1. Overview

The city visualization gives you *topology* but not *meaning*. You can see that buildings exist and wires connect them, but you can't read what's inside a building without selecting it and wading through a raw metadata dump. You can see `calls` edges rendered as overhead wires, but there's no way to follow them — to ask "who calls this method?" or "what does this class depend on at runtime?"

This epic closes three specific gaps:

1. **Method signatures in the detail panel** — When you select a class or method, you see the full API surface: visibility, parameters, return types, and async/static markers.
2. **Call graph navigation** — From any selected node, see its outgoing calls and incoming callers, highlight call edges in the canvas, and fly to either end.
3. **Ambient visibility encoding in city view** — Color-code floor bands on class buildings by access modifier so you can read the public API surface at a glance without selecting anything.

### Motivation

The diagram_builder codebase itself is the primary test case. It is a TypeScript monorepo with ~4 packages that have non-trivial call graphs. Today the tool shows you that connections exist but not what they mean or how to follow them. This epic makes the tool genuinely useful for code comprehension, not just visualization.

### What This Epic Is Not

- Does not add new AST constructs to the parser (decorators, enums, type aliases) — deferred.
- Does not change layout algorithms — spatial arrangement is out of scope.
- Does not add edge filtering or search — future epic.

---

## 2. Current State

### NodeDetails Panel (`packages/ui/src/features/canvas/NodeDetails.tsx`)

Today shows: type icon + label, type, ID, LOD level, XYZ position, depth, `methodCount` (count only), `visibility` flag, raw metadata key/value dump.

Does NOT show: the method list for a class, method parameters/return types, visibility per method, async/static flags, or any call relationship data.

### Edge Access

`parseResult.graph.edges` is in the canvas store. `NodeDetails` receives only `nodes` as props — no edges. The `GraphRenderer` already filters edges for rendering, but no selection-aware edge lookup exists.

### Call Edges in City View

`calls` edges render as `OverheadWire` components via the `CitySky` orchestrator. They appear visually but have no selection state — selecting a node does not change wire appearance.

---

## 3. Sub-Epic Breakdown

### 14-A: Class & Method Detail Panel (3 stories)

Replace the raw metadata dump with structured, readable panels for class, method, and file nodes.

### 14-B: Call Graph Navigation (4 stories)

Add call relationship context to the detail panel. Highlight call edges on the canvas when a node is selected. Click to fly to caller/callee.

### 14-C: Ambient Visibility Encoding (3 stories)

Color-code MethodRoom floor bands by access modifier (public/protected/private/constructor) so the API surface is readable at a glance.

---

## 4. Technical Notes

### Method Signature Data Shape

Methods are **individual IVMNodes** of `type === 'method'`, not embedded objects on the class node. They are linked to their parent class via `parentId` and `contains` edges. The available properties on a method node are:

```typescript
// node.type === 'method'
node.metadata.label           // "ClassName.methodName"
node.parentId                 // class node ID
node.metadata.properties = {
  visibility: 'public' | 'protected' | 'private'  // defaults to 'public'
  isStatic: boolean
  isAsync: boolean
  isGenerator: boolean
  isConstructor: boolean      // true when name === 'constructor'
  parameters: number          // COUNT only — parameter names/types NOT in graph
  returnType: string | undefined
}
```

**Critical:** `parameters` is a **number** (count), not an array. Parameter names and types are not stored in the graph. Display as `(N params)` or `()` for zero params.

### Edge Access Pattern

```typescript
const edges = parseResult?.graph.edges ?? []
const outgoing = edges.filter(e => e.source === nodeId && e.type === 'calls')
const incoming = edges.filter(e => e.target === nodeId && e.type === 'calls')
```

For large graphs, build a `Map<nodeId, { outgoing: IVMEdge[]; incoming: IVMEdge[] }>` once when `parseResult` changes (story 14-4).

### Call Edge Highlighting

Requires:
1. `highlightedEdgeIds: Set<string>` in canvas store
2. `OverheadWire` reads this set and adjusts opacity/color
3. Node selection populates the set; deselect clears it

### Visibility Color Palette

**Two inconsistent sources exist today** — Story 14-8 unifies them via `visibilityPalette.ts`:

| Modifier | Hex | Source |
|----------|-----|--------|
| `public` | `#60a5fa` (blue-400) | `METHOD_ROOM_COLORS` (heightUtils.ts) |
| `protected` | `#f59e0b` (amber-400) | `METHOD_ROOM_COLORS` |
| `private` | `#6b7280` (gray-500) | `METHOD_ROOM_COLORS` |
| `constructor` | `#34d399` (emerald-400) | `METHOD_ROOM_COLORS` |
| `static` | `#a78bfa` (purple-400) | `METHOD_ROOM_COLORS` |
| `unknown` | `#6b7280` (gray-500) | fallback |

The `VISIBILITY_COLORS` RGB triplets in `floorBandUtils.ts` use **different values** today. Story 14-8 creates `visibilityPalette.ts` as the single source of truth; both `METHOD_ROOM_COLORS` and `VISIBILITY_COLORS` derive from it.

---

## 5. Story Map & Critical Path

| Story | Sub-Epic | Title | Priority |
|-------|----------|-------|----------|
| 14-1 | 14-A | Class method list in detail panel | CRITICAL |
| 14-2 | 14-A | Method signature detail view | HIGH |
| 14-3 | 14-A | File metrics panel | MEDIUM |
| 14-4 | 14-B | Edge index utility | CRITICAL |
| 14-5 | 14-B | Call relationship panel section | HIGH |
| 14-6 | 14-B | Call edge canvas highlighting | HIGH |
| 14-7 | 14-B | Call node navigation (fly-to) | MEDIUM |
| 14-8 | 14-C | Visibility color constants | CRITICAL |
| 14-9 | 14-C | MethodRoom floor band visibility coloring | HIGH |
| 14-10 | 14-C | Visibility legend in layer toggle panel | LOW |

```
14-1 → 14-2 → 14-3          [14-A, sequential]

14-4 → 14-5 → 14-7          [14-B]
     → 14-6                  [14-B, parallel with 14-5]

14-8 → 14-9 → 14-10         [14-C, sequential]
```

14-A, 14-B, and 14-C can run in parallel — they touch different parts of the codebase.
