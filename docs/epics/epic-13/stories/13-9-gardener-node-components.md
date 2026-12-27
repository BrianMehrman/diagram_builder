# Story 13.9: Gardener Node Components

Status: review

## Story

**ID:** 13-9
**Key:** 13-9-gardener-node-components
**Title:** Gardener Node Components (Trees, Saplings, Groves)
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-C: Gardener Skin
**Priority:** HIGH - First half of the organism visual language

**As a** user,
**I want** every node kind rendered in an organic language (trees, saplings, groves),
**So that** the Gardener skin is a complete alternative to buildings — same positions, same data.

**Spec Reference:** `docs/specs/2026-07-07-one-world-two-skins-design.md` — Semantic mapping table
**Visual Reference:** `docs/mockups/one-world-two-skins.html` (Gardener toggle)

---

## Acceptance Criteria

- **AC-1:** `skins/gardener/` draws every kind the Architect skin renders: tree (class), old-growth tree (base class: wider trunk, larger canopy, warm bark), pale birch (interface), see-through tree (abstract class), sapling (function), mound (variable), stones (enum), standing stone (external library), soil bed (file), soil arc (folder)
- **AC-2:** Each component consumes the same layout data as its Architect counterpart: position from the shared layout, footprint scale, containment height mapped to trunk height + canopy density (`getContainmentHeight` reused — no gardener-specific height math)
- **AC-3:** Canopy density encodes method count: one clump of leaves per method, at least one. No cap, because the city has none for its rooms
- **AC-4:** All plants are drawn in batches, not one component per plant (changed 2026-12-26 with the owner's agreement: in 13-19, hundreds of separately drawn objects made the city about 7 times slower). The draw-call limits of `city-performance.spec.ts` hold for both skins
- **AC-5:** `gardenerSkin.Structures` renders the conformance fixture graph — enrolls in the 13-5 harness and passes render-safety cases
- **AC-6:** Unit tests for the choice of plant per kind, and for how plants grow
- **AC-7:** All four CI checks pass

---

## Tasks/Subtasks

### Task 1: Geometry utilities (AC: 2, 3, 4)
- [x] `skins/gardener/treeGeometry.ts`: deterministic branch/leaf layout from node id seed (reuse 13-6 `seededRandom`), trunk height from `getContainmentHeight`, canopy cluster count from method count — pure functions, unit tested

### Task 2: Node components (AC: 1, 2, 6)
- [x] `Plants`: all kinds in batches of limbs and clumps; soil colors for files and folders
- [x] `GardenerStructures` orchestrator mirroring CityBlocks' type-switched routing

### Task 3: Register skin (AC: 5)
- [x] Add `gardenerSkin` to the registry with `Structures` real, other slots temporarily aliasing Architect's (replaced in 13-10/13-11)
- [x] Conformance harness passes for gardener Structures

### Task 4: Verify (AC: 7)
- [x] All four CI checks

---

## Dev Notes

- Seeds come from `relativeId` (`layout/engines/layoutKeys.ts`), not from the node id: ids contain the folder of the import, which is a new one each time for a Git repository.
- Deterministic per-node seeding matters: the same class must grow the same tree every session.
- Reuse the LOD hooks as-is — trees respect the same `lodLevel` visibility rules as buildings (signs/labels come free via existing sign system if positions match).
- Aliasing Architect slots during this story keeps the skin registrable without blocking on 13-10/13-11; the toggle UI (13-12) does NOT ship until aliases are gone.

## Dev Agent Record

### Completion Notes (2026-12-27)

- Every plant is made of two shapes: limbs (a cylinder) and clumps (a rounded stone). That gives two draw calls for each opacity in use, for the whole garden. One new option was needed: instances of `InstancedBatch` can be turned.
- A plant fills the box of the building it replaces (`getBuildingConfig`). Labels, signs, edges and the indicators borrowed from the city therefore fit without changes.
- The same node always grows the same plant, also after a new import of a Git repository.
- X-ray looks through the leaves at the branches. Selection, hover and double click work as in the city (tried in 13-10, not in this story). Focus and the transit map mode use the same code; the transit map was not tried.
- Nested types are blossoms on top of a tree, where the city has roof gardens.
- Names are drawn once, on the sign or on a label.
- **Shared by both skins now:** `DistrictGrounds`, `CityLabels` and `placeNodes` were taken out of `CityBlocks` and `CityDistricts`. The city looks the same.
- `gardenerSkin` is registered and passes the conformance suite, which now runs for both skins. Nobody can choose it in the app yet: the switch is story 13-12.

**Measured** with a real import of `packages/ui/src` (about 2,000 nodes), whole city in view, software rendering:

| Skin | Draw calls | Median time per frame |
| --- | --- | --- |
| City | 355 | 136 ms |
| Garden | 254 | 175 ms |

The garden has fewer draw calls but more triangles. Not measured with a graphics card. All positions are the same in both.

**Checks:** type-check, lint, format, build; unit tests ui 2,381 of 2,382, parser 664, api 603, core 477, cli 65; 116 Chromium tests. The one failure was "1000 nodes in under 50ms" in `radialCityLayout.test.ts`: 66 ms while three suites ran at the same time, and it passes alone, 3 of 3. The layout was not changed.

**Limits**
- Edges, ground grid and indicators still come from the city (13-10, 13-11).
- The methods of a class cannot be seen one by one, as the city's rooms can (13-14).

### File List

New in `packages/ui/src/features/canvas/`: `skins/gardener/` (`GardenerStructures.tsx`, `Plants.tsx`, `plantItems.ts`, `plantKinds.ts`, `treeGeometry.ts` and two tests), `layouts/city/CityLabels.tsx`, `DistrictGrounds.tsx`, `placedNodes.ts`
Changed: `CityBlocks.tsx`, `CityDistricts.tsx`, `InstancedBatch.tsx` and its test, `districtGroundUtils.ts`, `skins/index.ts`, `skins/index.test.ts`, `skins/skinConformance.test.tsx`, `tests/e2e/city-performance.spec.ts`

### Deployment

Only the UI changes. No settings, no data, no order.

---

## Dependencies
- 13-4 (skin seam), 13-5 (harness), 13-6 (seeded PRNG)
