# Story 14.5: Call Relationship Panel Section

Status: ready-for-dev

## Story

**ID:** 14-5
**Key:** 14-5-call-relationship-panel
**Title:** Call Relationship Panel Section
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-B: Call Graph Navigation
**Priority:** HIGH

**Depends on:** 14-4 (edge index); 12.5-6 (call edges from callers) — done

**As a** developer who selected a method or class,
**I want** the detail panel to show what it calls and what calls it,
**So that** I can understand its role in the call graph without leaving the visualization.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

> **Rechecked 2026-12-29 (after Epic 13).** What changed since 2026-05-16:
>
> - **Where a call starts in real data:** at a **method** or a top-level **function**, or at the **file** for a call outside any function. **Never at a class.** A class is only ever a call *target* (a `new Foo()` call). So "what does this class call?" is always empty if you read only the class's own edges. For a class, the panel must read the edges of the class **and of its methods** (decision below). Targets are function, class or method.
> - One edge per (caller, callee): repeated calls collapse into one. So N counts distinct callees/callers, not call sites.
> - The edge index is not in the store any more (see 14-4): use `useEdgeIndex()` and `getNodeEdges`. `nodes` (full graph, passed by `RightColumn`) still holds the labels.
> - The methods of a class: `methodsByParent(graph)` (`interior/methodIndex.ts`), already cached.
> - Method labels are `"Class.method"` (the label is the node name). A top-level function's label is its name; a file's label is the file name.
> - `getNodeIcon` is a private function in `NodeDetails.tsx` and knows `interface`, `enum`, `variable`, `namespace` now. Move it to a small shared module instead of copying it.
> - Fly-to: `requestFlyToNode` is handled by `usePendingFlyTo` (`features/navigation`). A method target flies inside its class; a function, class or file target flies to it from outside. In both skins.
> - `properties.uncertain === true` on a call edge marks a match by name only (parser `call-resolver.ts`). The panel shows a small `?` for it.

---

## Context for Implementors

### Files to modify
- `packages/ui/src/features/canvas/NodeDetails.tsx` — render the section for `method` and `class`; import the icon helper from its new module
- `packages/ui/src/features/canvas/NodeDetails.test.tsx`

### Files to create
- `packages/ui/src/features/canvas/components/CallRelationships.tsx` and `CallRelationships.test.tsx`
- `packages/ui/src/features/canvas/components/callRelations.ts` and `callRelations.test.ts` — the pure part: `callRelations(index, node, methodsOfClass): { calls: CallEntry[]; calledBy: CallEntry[] }`
- `packages/ui/src/features/canvas/components/nodeIcon.ts` — `getNodeIcon(type)` moved out of `NodeDetails.tsx` (keep its tests green)

### The rule for a class (decided, see Decision)

Let `own` = the class id plus the ids of its methods. `calls` = `calls` edges whose source is in `own` and whose target is **not** in `own`. `calledBy` = edges whose target is in `own` and whose source is **not** in `own`. Calls inside the class are left out: they are the class talking to itself. For a method, `own` is just the method id. Each entry keeps the own end, so a class entry can read `ownMethod → other`.

### Entry

`{ edge, otherId, ownId }`. Label from `nodeMap.get(otherId)?.metadata.label ?? otherId`. Short form `Class.method`: dimmed `Class.`, normal `method`. Cut at 40 characters with `…`. Icon by node type (`🔧` method, `🏛️` class, `⚡` function, `📄` file).

---

## Acceptance Criteria

- **AC-1:** For a `method` or `class`, a "Calls (N)" section lists the nodes it calls
- **AC-2:** A "Called by (N)" section lists the nodes that call it
- **AC-3:** Each entry: icon by type, label (dimmed class prefix), cut at 40 characters; a `?` when the call is `uncertain`; for a selected class, the own method name before the arrow
- **AC-4:** A section with no entries shows "None" (dim); the header stays
- **AC-5:** More than 5 entries → the first 5 and a non-clickable "…N more" line
- **AC-6:** Each entry is a `<button>`: `selectNode(otherId)` and `requestFlyToNode(otherId)` on click (this is also the whole of story 14-7's behaviour; see there)
- **AC-7:** Rendered only for `method` and `class` nodes
- **AC-8:** Lookups use `getNodeEdges` from the edge index; no scan of `graph.edges`
- **AC-9:** No graph loaded (`useEdgeIndex()` is `null`) → "Calls unavailable", no crash
- **AC-10:** For a class: edges between the class's own methods are not listed; an edge from one of its methods to another class is
- **AC-11:** A target id that is not in `nodes` shows the raw id, no crash
- **AC-12:** The panel is the same in both skins: a test selects a node and clicks an entry with the garden skin active and with the architect skin active (`setActiveSkin`), and both give the same store calls. (Drawing is tested in 14-6.)
- **AC-13:** Tests next to the source; no `any`; `NodeDetails.tsx` stays ≤ 500 lines

---

## Tasks

Each task starts with the failing test.

### Task 1: `callRelations` (AC: 1, 2, 8, 10)
Tests with the shapes of real data: a method that calls a function and a method of another class; a function (top-level, `file` source) calling a class; a class whose method calls out and whose other method is called by a function; an internal call is skipped; two methods of a class calling the same function give two entries (one per edge). Use `createGraph` and `EDGES` style fixtures from `skins/conformanceFixtures.ts` for node and edge shapes.

### Task 2: Move `getNodeIcon` (AC: 13)
Move without changes; the existing "correct icon for each node type" test must pass.

### Task 3: CallRelationships (AC: 3–7, 9, 11, 12)
Tests: counts and labels; "None"; 6 entries → 5 + "…1 more"; a click calls both store actions with the other id; `?` for uncertain; `null` index; unknown id; both skins.

### Task 4: Wire into NodeDetails (AC: 7)
Test: a file node shows no call section; a method and a class do.

---

## Decision

**Decided by the owner on 2026-12-29:** a selected class shows the calls of its methods, as recommended below.

**What "Calls" means for a class.** Recommendation: include the calls of its methods (above), because a class never starts a call itself and an empty section would be useless. Alternative: show only direct edges of the class (callers of `new Foo()`), which is almost always empty for "Calls". Needs the product owner's yes before work starts; the story assumes the recommendation.

---

## Dev Notes

- Do not show line numbers or argument counts: an edge keeps those of one call only.
- A node can be both a caller and a callee of the same node: it then appears in both sections.
