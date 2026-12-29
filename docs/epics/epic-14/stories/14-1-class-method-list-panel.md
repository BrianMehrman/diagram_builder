# Story 14.1: Class Method List in Detail Panel

Status: in-progress

## Story

**ID:** 14-1
**Key:** 14-1-class-method-list-panel
**Title:** Class Method List in Detail Panel
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-A: Class & Method Detail Panel
**Priority:** CRITICAL — Foundation for method-level insight

**As a** developer viewing the 3D world (city or garden),
**I want** the detail panel for a class node to show its full method list with visibility, parameter count, return type and modifier flags,
**So that** I can read the public API surface of a class without opening the source file.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

> **Rechecked 2026-12-29 (after Epic 13).** What changed since 2026-05-16:
>
> - **Most method fields never reach the UI.** The API reads nodes from Neo4j with fixed columns (`getFullGraph` in `graph-service.ts`). Only `visibility`, `methodCount`, `loc`, `complexity` and the line range are columns. `isStatic`, `isAsync`, `isGenerator`, `isConstructor`, `parameters` and `returnType` are written by the parser (`graph-builder.ts`) and stored inside the `n.metadata` JSON text, but the graph query does not read that text back (except for interfaces, via `interface-methods.ts`). So today a method node in the UI has only `label`, `loc`, `complexity`, `location`, `visibility`. This story adds the missing API step (Task 1); 14-2 and 14-3 use it too.
> - The panel works on the **full graph** (`parseResult.graph.nodes`, passed by `RightColumn`). Methods are there; the layout graph (Symbol tier) does not have them.
> - The method list of a class already exists as a cached index: `methodsByParent(graph)` in `interior/methodIndex.ts` (sorted public → protected → private). Do not filter `nodes` again.
> - Both skins draw methods inside a structure (architect rooms, garden leaf clusters) and both take the colour from `methodColor()` in `interior/methodLook.ts`. The panel must use the same function, so a dot in the list and the room or cluster have the same colour.
> - `NodeDetails.test.tsx` lives in `features/canvas/`, not in `components/`.
> - Interfaces now have no method nodes but carry `properties.methods` (names only, see `interior/insideMethods.ts`).
> - The raw dump in `NodeDetails.tsx` prints the whole `properties` object as one JSON string, and there is a "Methods" row for `methodCount`.

---

## Context for Implementors

### Data that really reaches the UI (verified parser → Neo4j → API → UI)

| Field on a method node | Reaches UI today? |
|---|---|
| `metadata.label` (`"Class.method"`), `parentId` (the class), `metadata.loc`, `metadata.complexity`, `metadata.location` | yes |
| `properties.visibility` (`'public'` when the parser finds no modifier) | yes (column) |
| `properties.isStatic`, `isAsync`, `isGenerator`, `isConstructor`, `parameters` (a count), `returnType` | **no, until Task 1** |

Class nodes: `methodCount`, `isAbstract`, `isExported`, `isDeprecated` arrive. The `methods` name list does **not** arrive for classes (it does for interfaces only). Method nodes exist for every method of a class, so the list is built from nodes.

`parameters` is a count, never names. `returnType` is the source text of the annotation, absent when there is none. `isConstructor` is true only for the name `constructor`; Python `__init__` is not flagged, so detect a constructor by name as `methodColor` does.

Existing edges of the same method (`contains`) are **not** sent by the API (the edge query leaves them out); use `parentId`.

### Files to modify
- `packages/api/src/services/graph-service.ts` — add the stored-metadata column for `method`, `function` and `file` nodes, merge the whitelisted values into `properties`, raise `GRAPH_SHAPE` from `'v2'` to `'v3'` (so an older cached graph is never served)
- `packages/api/src/services/graph-service.test.ts` — a method row with stored metadata gets `parameters`/`returnType`/flags in its `properties`
- `packages/ui/src/features/canvas/NodeDetails.tsx` — a class shows `MethodList`; leave out what the list replaces
- `packages/ui/src/features/canvas/NodeDetails.test.tsx`
- `packages/ui/src/features/canvas/interior/methodLook.ts` — export `isConstructorMethod(name)` (the check now inline in `methodColor`) and use it there

### Files to create
- `packages/api/src/services/node-detail-properties.ts` and `node-detail-properties.test.ts` — a pure reader, like `interface-methods.ts`: takes the stored JSON text and the node type, returns only whitelisted keys with the right types, else `undefined`. Whitelist: method `isStatic isAsync isGenerator isConstructor` (boolean), `parameters` (number), `returnType` (string); function `parameters isAsync isGenerator`; file `metrics` (object with the six numbers), `parseError` (string). A key of the wrong type is dropped; broken JSON gives `undefined`.
- `packages/ui/src/features/canvas/components/MethodList.tsx` and `MethodList.test.tsx`

Nodes imported before the storage change that wrote `n.metadata` have no stored text: the reader returns nothing and the panel shows what it has (see AC-9). Re-importing fixes that; no migration.

### Reuse (do not rewrite)
- `methodsByParent(graph)` — `interior/methodIndex.ts` (the class's methods, sorted)
- `insideMethods(structure, methods)` and `InsideMethod` — `interior/insideMethods.ts` (name + node; interface method names too)
- `methodColor`, `methodName` — `interior/methodLook.ts`

### Do not
- Do not add a prop to `NodeDetails`. It reads `selectedNodeId` from the store and gets `nodes`. The graph for `methodsByParent` is `useCanvasStore((s) => s.parseResult?.graph)`.
- Do not add anything to `store.ts` (it is at 500 lines, the project limit).

---

## Acceptance Criteria

- **AC-1:** Selecting a class shows a "Methods (N)" section, N = number of method nodes of that class
- **AC-2:** One line per method: colour dot, short name, then `(N params)` when N > 0, then `→ ReturnType` when there is one. No `(0 params)`, no `→ undefined`. Format: `● parse  (2 params)  → ParseResult`
- **AC-3:** The dot colour is `methodColor(...)` — the same colours as the rooms (architect) and leaf clusters (garden): public, protected, private, constructor, static
- **AC-4:** Small tags after the name: `async`, `static`, `gen`. A constructor shows the tag `ctor`
- **AC-5:** Order is the order of `methodsByParent` (public, protected, private; stable inside a group)
- **AC-6:** A class with no method nodes shows "No methods", no crash
- **AC-7:** The list scrolls (`max-h-48 overflow-y-auto`) when there are more than 6 entries
- **AC-8:** An interface shows its method names (from `insideMethods`), names only, no dot colour tiers, no tags
- **AC-9:** When `parameters`, `returnType` or flags are absent (older import, or a language without them) the line shows just the dot, name and tags that are known — no crash, no `undefined` text
- **AC-10:** For `class` nodes the "Methods" count row and the `methods`/`methodCount` entries in the raw dump are gone, because the list replaces them
- **AC-11:** The same panel is shown in both skins; a test checks the dot colours equal `methodColor` for the same entries, which both interiors use (so garden and city cannot differ)
- **AC-12:** API: a method node from `getFullGraph` has `parameters`, `returnType`, `isStatic`, `isAsync`, `isGenerator`, `isConstructor` in `metadata.properties` when stored; a function has `parameters`, `isAsync`, `isGenerator`; a file has `metrics`. A value of the wrong type is dropped
- **AC-13:** Tests next to the source; no `any`; each file ≤ 500 lines

---

## Tasks

Each task starts with the failing test.

### Task 1: API returns the detail properties (AC: 12)
1. Test `node-detail-properties.test.ts`: whitelisted keys pass; unknown keys, wrong types, broken JSON and `null` give nothing.
2. Test in `graph-service.test.ts` with a mocked row that has the stored text.
3. Implement the reader; extend the node query with `CASE WHEN n.type IN ['method','function','file'] THEN n.metadata END` (like `interfaceMetadata`); spread the result into `properties` before `...(node.properties ?? {})`; raise `GRAPH_SHAPE`.

### Task 2: `isConstructorMethod` helper (AC: 3, 4)
Test first (`constructor`, `__init__`, other names), then export it from `methodLook.ts` and use it in `methodColor`.

### Task 3: MethodList (AC: 1–9, 11)
Props: `{ structure: IVMNode; graph: IVMGraph }`. Builds entries with `insideMethods(structure, methodsByParent(graph).get(structure.id) ?? [])`. Tests: header count; a public method with params and return type; 0 params and no return type hide their parts; constructor gets `ctor`; `async`/`static`/`gen` tags; empty state; order; interface shows names only; colours equal `methodColor`.

### Task 4: Wire into NodeDetails (AC: 1, 7, 10)
Test in `NodeDetails.test.tsx` (class selected shows the list; no "Methods" count row; raw dump has no `methods`/`methodCount`). Then render `MethodList` for `class` and `interface`, and filter those keys out of the dump.

---

## Dev Notes

- Real shapes to copy for fixtures: `interior/interiorFixtures.ts` (a class with public/private/protected/static methods) and `skins/conformanceFixtures.ts`.
- Payload: only `method`, `function` and `file` nodes read the stored text, and the reader keeps a few small keys, so the response does not grow by the whole metadata.
- Static colour: `methodColor` checks `isStatic`, which was never set in real data before Task 1. After this task static methods really turn purple in both skins; 14-8/14-9 tests should expect that.
