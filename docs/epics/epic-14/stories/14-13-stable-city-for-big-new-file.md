# Story 14.13: A Big New File in the Root Does Not Move the City

Status: review

## Story

**ID:** 14-13
**Key:** 14-13-stable-city-for-big-new-file
**Title:** A Big New File in the Root Does Not Move the City
**Epic:** Epic 14 - Semantic Code Intelligence
**Phase:** Epic 14-D: Follow-ups from the Epic 13 review
**Priority:** LOW - Only small repositories with a full center; the city is still correct, only not stable

**As a** user who imports the same repository again after a change,
**I want** the files I know to stay where they were, also when the new file is large and lands in the root folder,
**So that** I do not have to learn the city again.

**Source:** Epic 13 independent review, finding 5 (low). **Proved** by the reviewer: a large new file in the root of a small repository (33 files) plans the whole city again, and 11 of the 33 files moved. Story 13-8 AC-3 allows 10% (3 files here); it holds for 200 files (the case the test covers).

---

## Cause, as traced in the code (2026-12-29, by the story writer; reading only, nothing run)

- The root folder is the **center**: a circle of fixed size `centerRadius` (`layout/engines/districtPlacement.ts:215-226`, `MIN_CENTER_RADIUS = 16`, plus `CENTER_ROOM = 12` around the farthest plot). It is stored as the district `.` (TOP_FOLDER) with `innerRadius 0`, and the first ring starts at `centerRadius + RING_GAP (2)`.
- `planFromMemory` (`layout/placementMemory.ts:338`) keeps known files and gives each new file a free place on the ground of its **own** folder (`ground.findPlace`, around line 408). For a new root file, that ground is the center. When the file is large (a plot is up to 20 wide, `blockLayoutUtils.ts:24`) and there is no free spot, `findPlace` returns null, `hasRoom` becomes false, and the code reaches line 421: `if (id === TOP_FOLDER) return null` ("The center cannot go outside").
- `null` from `planFromMemory` makes `RadialCityLayoutEngine.layout` use `planCity` (`radialCityLayout.ts:93-94`): the **whole city is planned again**, as for a first import. In a small city the rings sit closer to the center, so a different center size moves many files (11 of 33).
- In a repository of 200 files the center usually has free spots, so the case does not show up there; that is why the test for 13-8 AC-3 passes.
- A **new folder** is handled: it goes outside as a new district (`ringFor`, `placementMemory.ts:437`). Only the center has no such way out.

---

## Acceptance Criteria

- **AC-1:** Fixture: a generated repository of 33 files, with at least 4 files in the root, planned with `planCity`, then the same files plus one new root file with 100 or more children (footprint 20, the largest). With `planFromMemory`, at most 3 of the 33 known files (10%) have another place. The fixture and the count are in a test that fails on the current code (11 moved).
- **AC-2:** The same holds for 3 such files added at once: at most 4 of the 33 files move (about 10% of 33 plus one).
- **AC-3:** The new file has a place that does not overlap any plot (`plotsOverlap`, `districtPlacement.ts:71`) and is inside the stored city (`parsePlacement` accepts the result; see 14-14 for the limits).
- **AC-4:** The result is the same for the same input (determinism test, as in `radialCityLayout.determinism.test.ts`), and a second import of the grown city moves nothing (0 files), as the current AC-3 test of 13-8 does.
- **AC-5:** The 200-file test of 13-8 AC-3 and the other 13-8 tests still pass.
- **AC-6:** The stored placement of a city with such a file loads again without a new version (no `PLACEMENT_VERSION` change).
- **AC-7:** All four CI checks pass.

---

## Tasks/Subtasks

### Task 1: Failing test first (AC: 1, 2)
- [x] In `packages/ui/src/features/canvas/layout/placementMemory.test.ts` (it has `moved()` at line 38 and the 20-import test at line 84): build 33 files with root files, plan, add one root file of size 20, call `planFromMemory`. Expect a plan (not null) and at most 3 moved. It fails now: `null`, or 11 moved after the fallback to `planCity`.

### Task 2: Give the overflow root file a place (AC: 1-4)
- [x] Follow the decision below (option A). In `planFromMemory` replace the `return null` at line 421 for the center with the chosen way out.
- [x] Keep `radialCityLayout.ts:97-105`, which needs `plan.districts.get(district)` for every plot; and the ground drawing, which reads `districtArcs`. Check how the plot is drawn when it lies outside its district's area, and fix that where the drawing reads it.

### Task 3: Verify (AC: 5-7)
- [x] Determinism, second-import, 200-file tests; all four CI checks. A picture or description of the new file in a small city is in the PR.

---

## Dev Notes

- Files: `layout/placementMemory.ts` (458 lines: at most 40 new lines; put anything larger in a new file `layout/centerOverflow.ts` with its test, so the file stays under 500), `layout/engines/districtPlacement.ts` (262 lines), `layout/engines/radialCityLayout.ts:93-105`.
- `store.ts` is at exactly 500 lines and is not needed.
- The first remembered city is not changed: only new files that do not fit the center are treated differently.

### Out of scope
- Making the center grow (it would move every ring).
- The 50% rule (`MIN_COMMON_SHARE`, line 50): it works as intended.
- Large new files in other folders: they already go outside with their folder.

### Decision (owner)
**Decided by the owner on 2026-12-29:** option A, the outermost ring.

Where does a root file go when the center is full?
- **A (recommended):** onto the outermost ring as an extra district that still belongs to the root, for example a district with its own id such as `.` plus a fixed suffix, labelled like the root. Known files do not move; the file is far from the other root files, which is a small visual cost. Needs `parsePlacement` and the drawing to accept a second district for the root (a few lines each).
- **B:** make the center bigger only when the new city would otherwise move more than 10% of the files, and accept a re-plan beyond that. Simpler to reason about, but it keeps the instability for small repositories.
- **C:** leave as is and document it. No code, the finding stays.

## Dev Agent Record

### Completion Notes (2026-12-29)

**Before (seen on the code of 14-14: 9 of the 11 tests in centerOverflow.test.ts failed):** `planFromMemory` returned `null` for the 33-file city plus one root file of size 20 (also for 3 such files). The fallback `planCity` then moved 5 of the 33 files for one new file, and all 33 for three (the story had 11 with another fixture). The fixture: 5 root files (sizes 6-10) and 28 files in 4 folders on 2 rings, coupled `coupleWithin(paths, 3)`.

**After:** 0 of 33 files move for one big root file (AC-1, limit 3) and for three (AC-2, limit 4).

**Design (option A):** a root file without room in the center goes to an extra district of the root on the outermost ring (or on a new ring when there is none). Ids: `.//overflow` (`ROOT_OVERFLOW`), then `.//overflow2`, ... A path never has `//` after a dot, so no real folder has the id. Known files do not move, the center does not grow, `PLACEMENT_VERSION` is unchanged (a stored city has the district as one more row, and the check only needs `.`).
- A stored city has no folder per plot, and the next import says "root" again. So `splitRootFiles` (centerOverflow.ts) finds a remembered root file's district by its position (ring radius and arc), and the file is known there: 0 moved (AC-4), also after JSON.
- In `planFromMemory`, a root file (new, or grown so that it no longer fits) that has no place in the center, or in its extra district, is put aside; it takes free room in an existing extra district first, else a new extra district behind everything else (`placeInNewOverflow`, with `ringFor`). The files of an extra district never move as a whole, unlike a folder that is too full.
- An extra district without files is not in the next plan (no empty ground).
- Readers: `radialCityLayout.ts` reads the district from the plot (`plot.district`), not from the file's folder, so the extra district gets its own `DistrictLayout` and arc (`ringDepth` 0). `DistrictGrounds.tsx` and `placedNodes.ts` use `shownDistrictId`: the ground and plots have the root's color and name (`top-level files`), the id is never shown. `cityDensity.ts` reads `plot.district` and treats the extra district as a normal ring (checked at density 0.2, 0.6, 2). Not changed, checked: `parsePlacement`/`toPlacement`/core `findPlacementProblem` (any string id; only `.` is required), `placementLimits.ts`, `smogUtils`/`useIndicators` (arc id as key only), `useCityFiltering` (district id as map key; edges between the extra district and the center count as between districts), `useDerivedViewMode`, `hierarchicalUtils`, `useCityLayout`. No camera/navigation code reads district ids.
- The existing test "is the same as searching the whole center" expected `null` when the center is full; that is the behaviour this story replaces. Its `null` branch now expects a plan in which old files stay, the files without room are in an extra district, and nothing overlaps. No other test was changed.

**How the new file looks in a small city:** a 20 x 20 plot (with its buildings) at the edge of the city on the outermost ring, on its own piece of ground with the color of the root and the sign `top-level files`, away from the other root files in the middle. Seen on screen on 2026-12-30 with a real import, in both skins: 0 of 33 files moved, and 0 of 34 on the next import.

**Found on screen and fixed (2026-12-30):** the colored ground of every folder was drawn mirrored (at -z instead of +z) since Epic 9, so the extra district's ground was not under its file. `DistrictGround.tsx` now turns the ring the other way; `DistrictGround.test.tsx` checks all four quarters.

### File List
- `packages/ui/src/features/canvas/layout/centerOverflow.ts` (new)
- `packages/ui/src/features/canvas/layout/centerOverflow.test.ts` (new)
- `packages/ui/src/features/canvas/layout/centerOverflow.limits.test.ts` (new)
- `packages/ui/src/features/canvas/layout/placementMemory.ts`
- `packages/ui/src/features/canvas/layout/placementMemory.test.ts` (null branch, see above)
- `packages/ui/src/features/canvas/layout/engines/layoutKeys.ts`
- `packages/ui/src/features/canvas/layout/engines/radialCityLayout.ts`
- `packages/ui/src/features/canvas/layout/engines/radialCityLayout.overflow.test.ts` (new)
- `packages/ui/src/features/canvas/layouts/city/DistrictGrounds.tsx`
- `packages/ui/src/features/canvas/layouts/city/DistrictGrounds.overflow.test.tsx` (new)
- `packages/ui/src/features/canvas/layouts/city/placedNodes.ts`
- `packages/ui/src/features/canvas/components/DistrictGround.tsx`
- `packages/ui/src/features/canvas/components/DistrictGround.test.tsx` (new)
- `docs/sprints/sprint-status.yaml`, this file

## Deployment

UI only; no data change, no order. Stored placements stay valid under A and C.

## Dependencies
- None. 14-14 uses the same file (`placementMemory.ts`): do not run them in parallel.
