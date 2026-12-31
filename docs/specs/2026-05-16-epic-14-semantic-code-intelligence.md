# Epic 14: Semantic Code Intelligence — Signatures, Call Paths & Visibility Encoding

> **Status:** Done (PR #23, merged 2026-12-30) (stories 14-1 to 14-10 rechecked 2026-12-29)
> **Date:** 2026-05-16
> **Author:** Brian / Sage (Principal Engineer review)

> **Rechecked 2026-12-29 (after Epic 13).** Epic 13 (One World, Two Skins, merged 2026-12-29) changed what this spec stands on. The ten stories were rewritten against the code as it is now. The main points:
>
> - **Two skins.** The v1 city, `cityVersion` and `isV2` are gone. What is drawn goes through a `SceneSkin` (`skins/`): architect (city: buildings, wires, rooms) and gardener (garden: trees, vines, leaf clusters). Every feature must show in both; `skinConformance.test.tsx` checks it, `SkinTexts` holds the words that differ. Shared decisions (what is visible, what is highlighted) are made once in shared hooks (`useOverheadEdges`, `useUndergroundEdges`, `useIndicators`).
> - **Data that is not in the UI yet.** The API reads nodes from Neo4j with fixed columns. Method `parameters`, `returnType`, `isStatic`, `isAsync`, `isGenerator`, `isConstructor` and the file `metrics` are written by the parser and stored as JSON text, but are not sent to the UI. Story 14-1 Task 1 adds them (a whitelisted reader, like the one for interface methods). `visibility`, `loc`, `complexity` and `methodCount` do arrive.
> - **Methods are not in the layout graph.** The city is laid out from the Symbol tier; method nodes exist only in the full graph (`parseResult.graph`). Panels and the floor bands must read the full graph. The edges the skins draw are *aggregated* class-to-class edges, not the method-level call edges (see 14-6).
> - **Call edges** start at a method, a top-level function or a file (never a class) and end at a function, class or method; one edge per pair. Interface methods are names only (`properties.methods`).
> - **`store.ts` is at the 500-line limit.** 14-4 and 14-6 add no store state: the edge index is a per-graph `WeakMap` cache (as `methodsByParent` and `useFocusNodeId` do) and the highlight is derived in `useOverheadEdges`.
> - **Epic 12.5-6 is done**, so the call-edge dependency is met.
> - **Follow-ups from the Epic 13 review** are section 14-D, stories 14-11 to 14-15 (see section 3 and the story map). They do not change the stories below.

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

Today shows: type icon + label, type, ID, LOD level, XYZ position, depth, parent id, `visibility`, `methodCount` (count only), flags (external, deprecated, exported), raw metadata dump (with `properties` as one JSON string). It is fed the nodes of the full graph by `RightColumn`, and does not depend on the skin.

Does NOT show: the method list for a class, method parameters/return types, async/static flags, file metrics, or any call relationship data.

### Edge Access

`parseResult.graph.edges` (the full graph) is in the canvas store. No selection-aware edge lookup exists. The `calls` edges of the full graph are method-level; the edges the skins draw come from the Symbol tier and are aggregated (see 14-4 and 14-6).

### Call Edges in the World

`calls` edges are drawn by the active skin: `CitySky` (`OverheadWire` per edge) in the city and `GardenerOverhead` (vines, one batch per edge type) in the garden. Both get their edges from `useOverheadEdges`. They have no selection-dependent look: selecting a node shows its edges but does not dim the others.

---

## 3. Sub-Epic Breakdown

### 14-A: Class & Method Detail Panel (3 stories)

Replace the raw metadata dump with structured, readable panels for class, method, and file nodes.

### 14-B: Call Graph Navigation (4 stories)

Add call relationship context to the detail panel. Highlight call edges on the canvas when a node is selected. Click to fly to caller/callee.

### 14-C: Ambient Visibility Encoding (3 stories)

Color-code the floor bands of class buildings, the method rooms inside them and the leaf clusters inside trees by access modifier (public/protected/private/constructor) so the API surface is readable at a glance, in both skins.

### 14-D: Follow-ups from the Epic 13 review (stories 14-11 to 14-15)

Not part of the semantic-intelligence feature. They fix the findings of the independent review of Epic 13 (latest codebase click wins, placement server hardening, a stable city for a big new file, storing every city, huge files staying readable). They are written in their own story files and tracked in `docs/sprints/sprint-status.yaml`.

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

**Rechecked 2026-12-29:** of these fields only `visibility` (default `'public'`) reaches the UI today; the others need the API step of 14-1. There is no `abstract` flag on methods. `isConstructor` is true only for the name `constructor` (Python `__init__` is detected by name in the UI). Methods of **interfaces** are not nodes: the interface node has `properties.methods`, a list of names. File nodes carry `properties.metrics` (also needs the API step); a file's `metadata.complexity` is the *maximum* complexity and its label is the file name only (`metadata.path` is the path).

### Edge Access Pattern

```typescript
const edges = parseResult?.graph.edges ?? []
const outgoing = edges.filter(e => e.source === nodeId && e.type === 'calls')
const incoming = edges.filter(e => e.target === nodeId && e.type === 'calls')
```

For large graphs, build a `Map<nodeId, { outgoing: IVMEdge[]; incoming: IVMEdge[] }>` once per graph (story 14-4). It is cached per graph object in `edgeIndex.ts`, not stored in `store.ts`.

**Rechecked 2026-12-29:** a call edge's source is a method, a top-level function or a file; its target is a function, class or method. A class never starts a call, so the panel for a class also reads the calls of its methods (14-5). One edge exists per caller-callee pair.

### Call Edge Highlighting

Requires (rewritten 2026-12-29, see 14-6):
1. A pure `callHighlight` function that maps the calls of the selected method or class to the Symbol-tier edges the skins draw (by their endpoints; the raw call-edge ids do not exist there)
2. `highlightOf(edge)` returned by the shared `useOverheadEdges`, so both skins use one decision
3. `OverheadWire` (city) and the vine batches of `GardenerOverhead` (garden) read it; the look (`#22d3ee`, dimmed opacity 0.12) comes from `views/wireUtils.ts` for both
4. Deselecting returns every edge to `default`; nothing is added to the store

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

The `VISIBILITY_COLORS` RGB triplets in `floorBandUtils.ts` use **different values** today. Story 14-8 creates `visibilityPalette.ts` as the single source of truth; both `METHOD_ROOM_COLORS` and `VISIBILITY_COLORS` derive from it (the bands through `new THREE.Color(hex)`, so the colour space matches the rooms). `methodColor()` in `interior/methodLook.ts` is the one function both skins' interiors use.

**Rechecked 2026-12-29:** the floor bands of the buildings get no method data in real data, because the layout graph has no method nodes; 14-9 feeds them from the full graph. The garden shows visibility inside a tree (leaf clusters) only; not on the outside (decided 2026-12-29, see 14-9). The legend (14-10) takes its words from `SkinTexts`.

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
| 14-11 to 14-15 | 14-D | Follow-ups from the Epic 13 review (separate stories) | LOW |

```
14-1 → 14-2 → 14-3          [14-A, sequential]

14-4 → 14-5 → 14-7          [14-B]
     → 14-6                  [14-B, parallel with 14-5]

14-8 → 14-9 → 14-10         [14-C, sequential]
```

14-A, 14-B, and 14-C can run in parallel — they touch different parts of the codebase.

**Rechecked 2026-12-29 — real dependencies and the best order:**

```
14-1 (API step + method list) → 14-2, 14-3          14-1 first: 14-2 and 14-3 need its data
14-4 → 14-5 → 14-7                                    14-7 is mostly a test of 14-5 and 14-2
14-4 → 14-6
14-8 → 14-9 → 14-10                                   14-9 needs the garden decision for 14-10's text
```

Recommended order: 14-1, 14-8, 14-4, 14-2, 14-3, 14-5, 14-9, 14-6, 14-7, 14-10. 14-1 and 14-8 can start together; 14-6 is the largest (both skins). Shared files: `NodeDetails.tsx` (14-1, 14-2, 14-3, 14-5: keep it a router and put each part in its own component) and `floorBandUtils.ts` / `methodLook.ts` (14-8, 14-9). Stories 14-11 to 14-15 do not depend on these and can run any time.
