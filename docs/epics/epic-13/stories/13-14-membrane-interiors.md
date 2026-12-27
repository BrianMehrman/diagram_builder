# Story 13.14: Membrane Crossing and Per-Skin Interiors

Status: ready-for-dev

## Story

**ID:** 13-14
**Key:** 13-14-membrane-interiors
**Title:** Membrane Crossing and Per-Skin Interiors
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-D: Continuous World
**Priority:** HIGH - The vision's threshold moment, in the one world

**As a** user flying toward a class,
**I want** its walls to go translucent and its interior to fade in as I cross the envelope,
**So that** entering a structure is a distinct, smooth threshold — not a cut.

**Spec Reference:** `docs/specs/2026-07-07-one-world-two-skins-design.md` — Phase 4; original vision `ux-3d-layout-vision.md` Level 3

---

## Acceptance Criteria

- **AC-1:** `SceneSkin` gains an `Interior` slot: `{ node: IVMNode; graph: IVMGraph; crossFade: number }` rendered inside a structure's envelope when camera proximity < threshold
- **AC-2:** Architect Interior = existing method rooms (Epic 11-2/11-3 components reused at their world positions); Gardener Interior = leaf-cluster detail (each method's leaf cluster resolves into distinct labeled foliage)
- **AC-3:** Membrane crossing: as camera distance to envelope shrinks, wall opacity ramps down and interior crossFade ramps up using `getLodTransition()`-style curves; crossing the surface completes the transition — no popping (crossfade unit-tested as a pure function of distance)
- **AC-4:** X-ray mode reuses the same Interior slot rendered at full crossFade from outside — one interior implementation per skin serves both membrane and x-ray
- **AC-5:** Interiors render ONLY for structures within interior LOD range (no whole-city interior cost); perf: medium fixture repo maintains the existing FPS budget from the LOD perf work
- **AC-6:** Conformance harness gains Interior cases (renders per skin, empty-methods class renders empty interior safely)
- **AC-7:** All four CI checks pass

---

## Tasks/Subtasks

### Task 1: Interior slot + crossfade math (AC: 1, 3)
- [x] Extend `SceneSkin`; pure `membraneCrossFade(distanceToEnvelope): { wallOpacity, interiorFade }` with tests

### Task 2: Architect interior (AC: 2, 4)
- [x] Adapt MethodRoom rendering into `ArchitectInterior`; wire x-ray to the slot

### Task 3: Gardener interior (AC: 2)
- [x] `GardenerInterior` — per-method foliage detail using treeGeometry clusters

### Task 4: Gating + perf + harness (AC: 5, 6, 7)
- [x] Proximity gating; FPS check on medium fixture; harness cases; all four CI checks

---

## Dev Notes

- Epic 8's membrane-threshold-transition (8-13) was built for the old scene-swap world — mine it for the opacity-ramp shader/material approach, but the state machine is replaced by the pure distance function.
- The vision's full organic "organelle" language (blobs/crystals/receptors by element type) is deliberately scoped OUT here — method-level interiors first. File a follow-up epic if organelle-level (statements/variables) detail is still wanted after using this.
- From 13-13: `canvas/hooks/structureEnvelopes.ts` has the box of every structure (`Envelope`, `EnvelopeIndex`, published in the store as `envelopes`), and `deriveViewMode` the inner core (`CELL_CORE_RATIO`). A flight to a method ends in that core. The walls are single-sided, so from inside the camera looks out through them: the interior has to be drawn.
- Unused but kept for you: `views/MembraneTransition.tsx`, `hooks/{useViewTransition,viewTransitionUtils}.ts`, layout engines `buildingLayout` and `cellLayout`.

## Dependencies
- 13-13 (derived viewMode, scene swap gone)

## Dev Agent Record

### Completion Notes (2026-12-27)

- **Methods were really missing.** The parser puts methods in the Detail tier (`lod` 5, `parentId` = class id) and the city is laid out from the Symbol tier, so `methodsByClass` was empty in real imports and a flight into a class showed an empty box. Proof: `tests/e2e/interiors.spec.ts` imports a real repository and expects 10 methods in the full graph and 0 in the Symbol tier. Interiors now take methods from the full graph (`interior/methodIndex.ts`).
- **Crossfade**: `interior/membraneCrossFade.ts` (reach 6, wall rests at 0.12). `SceneSkin.Interior` receives `{ node, graph, crossFade }` plus the extra props `envelope`, `methods`, `wallOpacity`.
- **One host for both skins**: `layouts/city/InteriorHost.tsx` picks the structures within range, nearest first, at most 12 (x-ray: range 60, same maximum), every 0.1 s, and keeps fades in a separate store (`interior/membraneStore.ts`), so only the few near structures re-render. `store.ts` is unchanged.
- **Architect**: one room per floor, name on each room, quiet inner walls (BackSide). **Gardener**: tree clump i is method i; near plants leave the shared batches (`InstancedBatch` `hidden`) and are drawn alone with fading leaves; marker clusters carry the names. Faded walls and leaves let clicks through (`inert`, `useWall`).
- **Flight** (`planFlight`) is skin-aware and ends at the front of the envelope, looking at the room or clump. View mode there is `building` (the earlier tests expected `cell`; updated).
- **Deleted**: `MembraneTransition.tsx`, `useViewTransition.ts`, `viewTransitionUtils.ts` (+test), `XRayBuilding.tsx`, `FloorLabels.tsx`, `getLodTransition`, `ROOM_LOD_THRESHOLD`, `shouldShowXRayDetail`.
- **X-ray** differs from before: it no longer swaps buildings for wireframes. Every structure of the city, far or near, is see-through (`useXRayWall` in walls and batches, functions and small kinds included) with its real outline drawn by `XRayOutlines` (one `lineSegments` for the whole city, no clicks). Only the interiors (rooms, names) are limited to the nearest 12 within 60. A see-through structure without an interior is still clickable. The first version of 13-14 limited the see-through walls to those 12 too; that was a regression and was corrected (`fix(ui): x-ray looks through the whole city again`).
- **Garden names**: the wood of a plant that shows its inside fades too (never below 0.3) and writes no depth, so its own branches no longer cover the names ("total" read "tal").
- **Perf** (real import of packages/ui/src, software GL, 120 fps cap in both): draw calls unchanged in overview and near the ground; inside a class +19 (architect) / +10 (gardener); after the x-ray fix: x-ray close up architect 918 → 380, gardener 136 → 205; x-ray from the overview architect 3767 → 356 (the old x-ray drew two objects per structure), gardener 253 → 254.
- Departures: none from the decisions; `Interior` props extended as allowed. Not done: 13-15 (near plane / speed).

### After the review (2026-12-27)

A review of 13-13 and 13-14 found five defects; each has a test that failed first.

1. **A selected method dimmed the whole city, also its class.** The city has no methods, so the focus looked for an id that is not there. `canvas/hooks/useFocusNodeId.ts` turns the selected method into the id of its class (from the full graph); `useFocusedConnections` returns it as `focusNodeId`. The method stays the selected node (details panel, HUD, gold room or cluster, breadcrumbs, `isSelected` of every structure). Followed the focus: the dimming of the buildings (class, abstract, base class, interface, function shop, `Building`), `groupFunctionShops` (function shops, small buildings, plants), and the edges (`useCityFiltering` visibleEdges, overhead, underground, `CitySky`, `GardenerOverhead`). Kept on the selected id: the details, HUD, breadcrumbs, the tilt assist, the radial overlay (it works on the full graph, where the method exists), the marks of rooms and clusters, `FilePlots`, the LOD 4 view of `useCityLayout` (a focal view without constraints does not prune, and positions must not move). A graph that holds the method itself keeps the method as focus. Class focus does not touch the interior or the wall fade: they depend on the distance and the x-ray, not on the selection.
2. **Double-click on a room or a leaf cluster did nothing.** `WorkspacePage` dropped the request when the node had no layout position (methods have none). `navigation/usePendingFlyTo.ts` now asks `flyToNode(id, layoutPos)` and `planFlight` finds the class; a node without any place does nothing and the request is cleared.
3. **An interface with methods.** The names do not reach the page: the parser puts `methods` and `methodCount` in the node's metadata, but `graph-storage` writes only `methodCount` as a column (and the metadata as JSON that `getFullGraph` does not read), so the UI gets `properties.methodCount` and no names (checked in a real import, `tests/e2e/interiors.spec.ts`). So no rooms were made from names. An interface without method nodes has no interior now (`interiorStructures`); before it had an empty box. Showing its methods needed the API to return the names: see "Interfaces show their methods" below.
4. **Nested types on a roof stayed solid in x-ray.** The tiers of `RooftopGarden` use `useXRayWall` (with the `key` on the material) and have an outline of their own while x-ray is on. The garden's blossoms are leaves of the same batch and were already as faint as the leaves; a test says so.
5. **A flight in Fly mode did not turn the camera** (see 13-13).

New tests: `skins/{skinFocus,skinNestedTypes}.test.tsx`, `hooks/{useFocusNodeId,useFocusedConnections.method,useFlightLook}.test.ts(x)`, `navigation/usePendingFlyTo.test.ts`, more cases in `interior/interiorStructures.test.ts`, `skins/skinInterior.test.tsx` and `tests/e2e/interiors.spec.ts` (the fixture repository has an interface `Shape` with three methods now).

### Interfaces show their methods (2026-12-27)

- **API**: `getFullGraph` reads the stored metadata text for interfaces only (`CASE WHEN n.type = 'interface' THEN n.metadata END`, so the text of other nodes does not leave the database), and `readInterfaceMethods` (`services/interface-methods.ts`) turns it into `metadata.properties.methods`; missing, broken, non-array or non-string data gives no names. Existing imports already have the text in `n.metadata`: no new import, no migration. `getParseResult` and the tiers keep the property (they copy the node's metadata).
- **Cache**: a graph cached by an older API has no names and lived `REDIS_TTL` seconds (300 by default). The keys of the full graph and the parse result now end in `:v2` (`GRAPH_SHAPE` in `graph-service.ts`), so the old entries are never read and expire by themselves; nothing needs to be cleared. Raise the version when the graph gains data again.
- **Other users**: the Mermaid exporter reads `properties.methods` for classes only; PlantUML, draw.io, SVG, PNG and glTF read no properties; search matches label and path; the details panel prints the metadata as JSON (an array more); the basic 3D layout drops arrays before it posts the graph to its worker. `getMethodCount` falls back to the names only when `methodCount` is missing; the parser always sets both.
- **UI**: an interior holds `InsideMethod` entries (`interior/insideMethods.ts`: `key`, `name`, optional `node`). Classes get entries with their method node; an interface gets one entry for each name, in order, with the key `name#index`, so an overload is two rooms. `MethodRoom` and the gardener `Cluster` take a `targetId`: the method's node, else the interface. So click selects the interface, double-click flies to it as before, hover shows it, and a room without a node is never marked. Buildings, trees and placements still depend on `methodCount` only. An interface without names keeps no interior. `flightPlan` needs no change: a flight to an interface is a flight to a structure.

### File List
See the commit `feat(ui): show what is inside a structure (13-14)`.
