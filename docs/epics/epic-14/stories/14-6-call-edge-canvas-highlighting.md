# Story 14.6: Call Edge Canvas Highlighting

Status: review

## Story

**ID:** 14-6
**Key:** 14-6-call-edge-canvas-highlighting
**Title:** Call Edge Canvas Highlighting
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-B: Call Graph Navigation
**Priority:** HIGH

**Depends on:** 14-4 (edge index); 12.5-6 (call edges from callers) — done

**As a** developer who selected a method or class,
**I want** that node's call edges to stand out while the other overhead edges dim, in the city (wires) and in the garden (vines),
**So that** I can see its runtime connections without reading the panel.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

> **Rechecked 2026-12-29 (after Epic 13).** What changed since 2026-05-16:
>
> - **The plan with `highlightedEdgeIds` in the store cannot work.** (1) `store.ts` is at the 500-line limit. (2) More important: the edges the skins draw are **not** the call edges of the full graph. The city is laid out from the Symbol tier (`useCityLayout`), where all method calls are *aggregated* to class-to-class (or file / function) edges with ids like `ClassA--calls-->ClassB` and a `breakdown` in `properties`. A set of raw call-edge ids never matches a drawn edge. The decision must be made on the **endpoints**, mapped to the Symbol tier (method → its class via `parentId`).
> - **There is no v1/v2 branch any more.** `isV2` and `cityVersion` are gone. What is drawn goes through a skin: `skin.Overhead` is `CitySky` (architect, `OverheadWire` per edge) or `GardenerOverhead` (gardener, vines). Both get their edges from the shared `useOverheadEdges(graph)`. The decision "which edge is highlighted" must be made **once** there, so the skins cannot drift apart (the rule of `skinConformance.test.tsx`).
> - `GardenerOverhead` draws all vines of one edge type as **one** batch (`VinesOfType`: one `Line segments`, two `InstancedBatch`es). A single vine cannot get its own opacity unless the batches are split by (type, highlight state).
> - The selected node of a method is a method id, but the focus of the city is its class (`useFocusNodeId`). `useOverheadEdges` already draws all edges of the focus, so the edges of a selected method's class are on screen; the highlight narrows them to the ones that involve the method.
> - `OverheadWire.test.ts` tests pure functions only (no render). Put the new maths in `views/wireUtils.ts` and test it there, plus a scene check in the skin test.
> - At LOD 4 the city graph can be `resolver.getView({ focalNodeId })`, which may hold the real node ids. The match therefore checks both: the endpoint pair and the raw edge id.
> - `WIRE_COLORS.calls` is `#34d399`; vines use `VINE_COLORS` (`skins/gardener/plantKinds.ts`).

---

## Context for Implementors

### Design (no store change, nothing added to `store.ts`)

1. **Pure function** `callHighlight(...)` in `hooks/callHighlight.ts`:
   - Input: the full graph, its edge index (14-4), `methodsByParent(graph)` and the selected id.
   - If the selected node is not a `method` or `class`, or it has no `calls` edges: return `null` (nothing dims).
   - `own` = the method id, or the class id plus its method ids. Take the `calls` edges (outgoing and incoming, via `getNodeEdges`) of every id in `own`.
   - Drop edges whose two ends are both in `own`.
   - Map each end to its Symbol-tier node: a method → its `parentId` (class); anything else → itself. Return `{ edgeIds: Set<string>, pairs: Set<string> }` where `pairs` holds `"<sourceGroup>-><targetGroup>"`.
2. **State of a drawn edge:** `highlighted` if `edgeIds.has(edge.id)` or `pairs.has(`${edge.source}->${edge.target}`)`; `dimmed` if there is a highlight and the edge is not in it; `default` when `callHighlight` is `null`.
3. **Shared hook:** `useOverheadEdges` (in `layouts/city/useOverheadEdges.ts`) returns one more value, `highlightOf(edge): 'highlighted' | 'dimmed' | 'default'`. It reads `selectedNodeId` and the graph from the store and uses `useEdgeIndex()`. Both skins call it; no skin decides on its own.
4. **Shared look** in `views/wireUtils.ts` (pure, tested): `CALL_HIGHLIGHT_COLOR = '#22d3ee'`, `HIGHLIGHT_OPACITY = 1`, `DIMMED_OPACITY = 0.12`, and `resolveWireLook(edgeType, state, baseColor, baseOpacity) → { color, opacity }`. Both skins use these, so a wire and a vine are highlighted with the same colour and dimmed to the same opacity.

Why this is the simplest design: the store has no room, the data is derived from the graph and the selection (like `useFocusNodeId` and `methodsByParent`), and the one decision sits in the one hook that both skins already share.

### Files to modify
- `packages/ui/src/features/canvas/layouts/city/useOverheadEdges.ts` — add `highlightOf`
- `packages/ui/src/features/canvas/views/wireUtils.ts` and `wireUtils.test.ts` — the constants and `resolveWireLook`
- `packages/ui/src/features/canvas/components/OverheadWire.tsx` — optional prop `highlight?: 'highlighted' | 'dimmed' | 'default'`; colour and opacity of the line and of the arrow cone from `resolveWireLook`; add it to both `useMemo` dependency lists. `WIRE_OPACITY` is 0.7 for `default`
- `packages/ui/src/features/canvas/layouts/city/CitySky.tsx` — pass `highlight={highlightOf(edge)}`; `GroundShadow` and `EdgeTypeLabel` stay as they are
- `packages/ui/src/features/canvas/skins/gardener/GardenerOverhead.tsx` — group the vines by (type, state), not by type only; pass colour and opacity per group (`Line` has `transparent` and `opacity`; the leaf and knot batches need a transparent material with the opacity). The grown vines stay memoised on the placed edges: the selection must not grow them again. `Paths` (the lines on the ground) stay as they are

### Files to create
- `packages/ui/src/features/canvas/hooks/callHighlight.ts` and `callHighlight.test.ts`
- `packages/ui/src/features/canvas/skins/skinCallHighlight.test.tsx` — one test run for each skin (pattern of `skinFocus.test.tsx`; harness in `conformanceHarness.tsx`)

---

## Acceptance Criteria

- [x] **AC-1:** Selecting a `method` or `class` that has calls: the wires/vines of its calls are `highlighted` (cyan `#22d3ee`, full opacity) and all other overhead edges are `dimmed` (opacity 0.12)
- [x] **AC-2:** For a selected class, the calls of its methods count too (same rule as 14-5); calls between its own methods do not
- [x] **AC-3:** Selecting anything else, selecting nothing, or a method with no calls: every edge is `default` (unchanged look)
- [x] **AC-4:** The match works on the Symbol-tier graph: a call from `ClassA.run` to `ClassB.go` highlights the drawn edge `ClassA → ClassB`; a call from a top-level function highlights the edge from that function; a call from top-level code highlights the edge from the file
- [x] **AC-5:** Only the overhead layer changes. Underground pipes/roots, ground shadows, ground paths in the garden and indicators are untouched
- [x] **AC-6:** **Both skins:** the architect draws `OverheadWire` with the highlight, the gardener draws vines with the same colour and opacities. A test for each skin draws the same fixture, selects a method, and checks from the scene that a highlighted line has the highlight colour and the others have the dimmed opacity. A second test checks both skins give the same set of highlighted edge ids (take it from `highlightOf`)
- [x] **AC-7:** Changing the selection does not grow the vines again (the memo on the placed edges is unchanged) and does not rebuild the layout
- [x] **AC-8:** `store.ts` is not changed (500 lines or fewer); `skinConformance.test.tsx` and the existing `OverheadWire` tests pass unchanged
- [x] **AC-9:** `resolveWireLook` and `callHighlight` are pure and tested without React or Three.js
- [x] **AC-11** (added by the owner, 2026-12-29): Selecting a method highlights the building of its class in the city, with the same glow as when the class itself is selected. The garden already does this with its tree. The method stays the selected node; a test for each skin checks it
- [x] **AC-10:** No `any`; tests next to the source; files ≤ 500 lines (`GardenerOverhead.tsx` is about 170 lines now)

---

## Tasks

Each task starts with the failing test.

### Task 1: `resolveWireLook` and the constants (AC: 1, 3, 9) — done
Test the three states for `calls` and `composes`. Implement in `wireUtils.ts`.

### Task 2: `callHighlight` (AC: 1–4, 9) — done
Tests with real shapes: method → method of another class; method called by a function; class with two methods that call out; internal call ignored; a `file` source; a selected `interface` → `null`; no edges → `null`; unknown id → `null`. Use `createGraph` from `skins/conformanceFixtures.ts` for the shapes but build a **separate fixture** (adding methods or edges to `conformanceGraph` would change the counts of the other tests).

### Task 3: `highlightOf` in `useOverheadEdges` (AC: 1, 3, 4, 7) — done
Test the hook with the store: select a method → the edge of its class pair is `highlighted` and another is `dimmed`; deselect → all `default`.

### Task 4: Architect (AC: 5, 6) — done
Add the prop to `OverheadWire`, pass it in `CitySky`. Scene test in `skinCallHighlight.test.tsx` for the architect.

### Task 5: Gardener (AC: 5–7) — done
Split the vine batches by (type, state). Scene test for the gardener, and the equal-set test.

### Task 6: The building of a selected method (AC: 11) — done
The buildings compare `selectedNodeId` with their own id, so a method never matches. Compare the focus node (`useFocusNodeId()`) instead.

---

## Dev Notes

- Colours in the garden: vines are green-ish (`#a3d65c`); cyan stands out on them, so one highlight colour is used for both skins.
- A drawn edge whose dominant type is not `calls` (for example a class pair with more `extends` than `calls`) is drawn underground (unless it is an edge of the selected node, which is always drawn) and gets the same state rules as any drawn edge: highlighted when it is in the call match, dimmed otherwise.

---

## Dev Agent Record

### Completion Notes (2026-12-29)

- `callHighlight` (pure, `hooks/callHighlight.ts`) maps both ends of every `calls` edge of the selected method (or class and its methods) to the Symbol tier (method → `parentId`) and returns `{ edgeIds, pairs }`. Calls inside the selected class are dropped; a pair of one node with itself is not kept; if no pair is left (a method that only calls inside its class) the result is `null`, so nothing dims.
- `useOverheadEdges` returns `highlightOf(edge)`: `highlighted` when the drawn edge id is in `edgeIds` (views that keep raw edges) or `source->target` is in `pairs` (aggregated edges), `dimmed` otherwise, `default` when there is no highlight. The function is a `useCallback` over a `useMemo` on the full graph, the edge index and the selected id, so it is stable while those stay; camera moves do not touch it.
- `wireUtils.ts`: `CALL_HIGHLIGHT_COLOR`, `HIGHLIGHT_OPACITY`, `DIMMED_OPACITY`, `WireHighlight`, `resolveWireLook`. Both skins use them.
- Architect: `OverheadWire` takes `highlight`; line and arrow cone get the look from `resolveWireLook`; both are rebuilt (and the old ones disposed) when the state changes. Dimmed ones use `depthWrite: false`. `transparent` was already `true`, the default look is unchanged.
- Gardener: `growVine` stays memoised on the placed edges (`grown`); a second memo groups the vines by `(type, state)`. `VinesOfType` has a fixed state (it is in the key), so `transparent` never changes on a material. Only dimmed groups are transparent with `depthWrite` off; default and highlighted groups look as before (highlighted: cyan, opacity 1). `Paths` and `GroundShadow` are untouched.
- AC-11: `ClassBuilding`, `BaseClassBuilding` and `AbstractBuilding` compute `isSelected` from `useFocusNodeId()` (the class of a selected method, else the selected node) instead of `selectedNodeId === node.id`. I used `useFocusNodeId` and not the `focusNodeId` of `useFocusedConnections`: that one keeps the method as focus when the given graph holds the method. `selectionGlow` and the hover glow are unchanged.
- `InterfaceBuilding` is unchanged: the parser creates method nodes for classes only (`graph-builder.ts`); the methods of an interface are names in its metadata, so no method node has an interface as parent.
- LOD 4: `useCityLayout` calls `getView({ baseTier: Symbol, focalNodeId })` without constraints, so no focal pruning happens and the graph is the Symbol tier, which has no methods (the tier materializer cuts them). The method is therefore not in the layout graph at LOD 4. Tests at LOD 4 (building glow in both skins, wires/vines, and `highlightOf` with a raw edge id with method ends) pass. A hand-made graph that held the method would still be handled by the building glow; the dimming by `useFocusedConnections` would not (existing behaviour, not changed).
- Tests must set `lodManualOverride`: without it `useLodCalculator` sets LOD 5 on the first frame whatever the test sets.
- `skinFocus.test.tsx`: its fixture had a raw call that starts at a class, which the parser never makes. With the highlight, class and method then differ in the look of that wire. The coordinator made the edge a `composes` edge; the comparison is as strict as before.

### Test-first record

- `wireUtils.test.ts`: `resolveWireLook` and the constants failed first (not exported). `useOverheadEdges.test.ts`: 9 tests failed first (no `highlightOf`). `skinBuildingGlow.test.tsx`: the 6 architect tests failed first (method selection did not light the building); the gardener ones passed from the start, which checks the tree still glows. `callHighlight.test.ts` was written together with the module; one test failed first for a self pair (`ClassA->ClassA`), which led to dropping self pairs.

### Checks

- All 2,913 UI unit tests, type-check, lint and the build pass. Seen in the browser with a real import, in both skins.

### File List

- `packages/ui/src/features/canvas/hooks/callHighlight.ts` (new)
- `packages/ui/src/features/canvas/hooks/callHighlight.test.ts` (new)
- `packages/ui/src/features/canvas/views/wireUtils.ts`
- `packages/ui/src/features/canvas/views/wireUtils.test.ts`
- `packages/ui/src/features/canvas/layouts/city/useOverheadEdges.ts`
- `packages/ui/src/features/canvas/layouts/city/useOverheadEdges.test.ts` (new)
- `packages/ui/src/features/canvas/layouts/city/CitySky.tsx`
- `packages/ui/src/features/canvas/components/OverheadWire.tsx`
- `packages/ui/src/features/canvas/skins/gardener/GardenerOverhead.tsx`
- `packages/ui/src/features/canvas/components/buildings/ClassBuilding.tsx`
- `packages/ui/src/features/canvas/components/buildings/BaseClassBuilding.tsx`
- `packages/ui/src/features/canvas/components/buildings/AbstractBuilding.tsx`
- `packages/ui/src/features/canvas/skins/callHighlightFixtures.ts` (new)
- `packages/ui/src/features/canvas/skins/skinCallHighlight.test.tsx` (new)
- `packages/ui/src/features/canvas/skins/skinBuildingGlow.test.tsx` (new)
- `packages/ui/src/features/canvas/skins/skinFocus.test.tsx`
- `tests/e2e/interiors.spec.ts` (a selected method now looks like its selected class in the city too)
- `docs/epics/epic-14/stories/14-6-call-edge-canvas-highlighting.md`
