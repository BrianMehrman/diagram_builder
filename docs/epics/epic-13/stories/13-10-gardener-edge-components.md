# Story 13.10: Gardener Edge Components (Vines and Roots)

Status: review

## Story

**ID:** 13-10
**Key:** 13-10-gardener-edge-components
**Title:** Gardener Edge Components (Vines and Roots)
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-C: Gardener Skin
**Priority:** HIGH - Second half of the organism visual language

**As a** user,
**I want** calls rendered as vines and imports/inheritance as roots,
**So that** edge tiers keep their meaning (overhead vs underground) in the organic language.

**Spec Reference:** `docs/specs/2026-07-07-one-world-two-skins-design.md` — Semantic mapping table
**Visual Reference:** `docs/mockups/one-world-two-skins.html`

---

## Acceptance Criteria

- **AC-1:** `VineEdge` renders call edges overhead: winding CatmullRom curve (canopy-to-canopy), green organic material — same source/target/visibility semantics as the city's wires. All vines of one type are one object (`GardenerOverhead`), not one component per edge
- **AC-2:** `GardenerUnderground` renders imports/inheritance underground: same routing tier and depth logic as `UndergroundPipes` (reuse `classifyEdgeRouting`, `calculatePipeRoute`/`getPipeDepth` or shared extractions of them — no duplicated routing math)
- **AC-3:** Edge-type differentiation carries over: the distinctions `getWireMaterialType`/`WIRE_DASHED_TYPES` express in the city (e.g. dashed `composes`) have organic equivalents (e.g. segmented/knotted vine), driven by the same edge-type input
- **AC-4:** `GardenerOverhead` and `GardenerUnderground` orchestrators respect the same store toggles as the city (`undergroundVisible`, `externalPipesVisible`, edge-tier visibility controls) — toggle semantics are skin-agnostic
- **AC-5:** Gardener passes conformance harness edge cases; Architect-slot aliases from 13-9 are removed for Overhead/Underground
- **AC-6:** Unit tests: curve generation is deterministic per edge id; toggles gate rendering
- **AC-7:** All four CI checks pass
- **AC-8:** The garden has its own `Ground` (a meadow). No story had it; it must not cover the roots (see 13-20)

---

## Tasks/Subtasks

### Task 1: Extract shared edge routing (AC: 2)
- [x] The routing functions were shared already (`pipeUtils`, `wireUtils`). Extracted instead: which edges are visible, as `useOverheadEdges` and `useUndergroundEdges`

### Task 2: VineEdge + RootEdge (AC: 1, 2, 3, 6)
- [x] `growVine` in `skins/gardener/edgeCurves.ts` — seeded winding curve, knotted variant per edge type
- [x] `growRoot` in the same file — pipe route reuse; pale and orange roots, because brown cannot be seen through soil

### Task 3: Orchestrators + registry (AC: 4, 5)
- [x] `GardenerOverhead`/`GardenerUnderground` with store-toggle gating identical to CitySky/CityUnderground
- [x] Replace registry aliases; harness passes

### Task 4: Verify (AC: 7)
- [x] All four CI checks

---

## Dev Notes

- Seeds come from `relativeId` (`layout/engines/layoutKeys.ts`), not from the node id: ids contain the folder of the import, which is a new one each time for a Git repository.
- Edge count is the perf hotspot (mermaid maxEdges lesson): vines use the same LOD-based edge-visibility filtering as sky wires — verify `isEdgeVisibleForLod` is applied in the shared path, not per-skin.

- From 13-20: draw all roots of one type as one object, before the ground (`renderOrder` -1), with a width in pixels, as `UndergroundPipes` does. One mesh per root cost 3 draw calls each. `getPipeSegments` gives the rounded route.

- The tops of plants are where the city's roofs are, so vines can use the same heights as `CitySky`.

## Dev Agent Record

### Completion Notes (2026-12-27)

- **One rule for both skins:** `useOverheadEdges` and `useUndergroundEdges` decide which edges are visible. The city and the garden only draw them differently. The visible list stays the same object while the camera moves, so vines are not made anew for every frame.
- **Vines** go from top to top with bends to the side. A vine of a file grows out of its bed. Leaves and a bud at the end point at what is called. `composes` has knots and gaps; no import makes such edges yet, so that is only unit tested.
- **Roots** are drawn by `UndergroundPipes` with another look (color and route), so width, order and arrowheads are the same as in the city.
- **Meadow** (AC-8): drawn before the roots and without depth, so it cannot hide them. The grid of the canvas is left out in the garden.
- A selected plant shows all of its edges with their type, as in the city.
- The same edge always bends the same way, also after a new import of a Git repository.
- Corrects 13-9: clicking, hovering and double-clicking a plant had not been tried. `garden.spec.ts` does now, and they work.

**Measured** with a real import of `packages/ui/src`, software rendering:

| View | City | Garden |
| --- | --- | --- |
| Whole city | 355 draw calls, 145 ms | 253 draw calls, 181 ms |
| Whole city, underground on | 361, 194 ms | 259, 306 ms |
| Near, with calls | 575, 136 ms | 361, 192 ms |

The garden needs fewer draw calls but has more and wider lines and more triangles, so it is slower without a graphics card. Not measured with one.

**Checks:** type-check, lint, format, build; unit tests ui 2,387 of 2,388, parser 664, api 603 (39 live tests skipped), core 477, cli 65; 119 Chromium tests. The one failure was the speed test "1000 nodes in under 50ms" (50.7 ms while three suites ran at once; 2 ms alone, 3 of 3). The new browser tests fail when plants cannot be clicked and when the meadow covers the roots.

**Found, not changed:** the keys C, X and U do nothing while a side panel is open. That is an older rule; 13-12 adds a key and should decide whether it stays.

### File List

New in `packages/ui/src/features/canvas/`: `layouts/city/useOverheadEdges.ts`, `useUndergroundEdges.ts`, `EdgeTypeLabel.tsx`; `skins/gardener/edgeCurves.ts` and its test, `GardenerOverhead.tsx`, `GardenerUnderground.tsx`, `Meadow.tsx`. New: `tests/e2e/garden.spec.ts`
Changed: `layouts/city/CitySky.tsx`, `components/CityUnderground.tsx`, `components/UndergroundPipes.tsx`, `Canvas3D.tsx`, `skins/index.ts`, `skins/gardener/GardenerStructures.tsx`, `Plants.tsx`, `plantKinds.ts`, `tests/e2e/underground-contrast.spec.ts`

### Deployment

Only the UI changes. No settings, no data, no order.

---

## Dependencies
- 13-9 (gardener structures for endpoints)
