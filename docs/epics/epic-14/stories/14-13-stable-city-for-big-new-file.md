# Story 14.13: A Big New File in the Root Does Not Move the City

Status: ready-for-dev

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
- [ ] In `packages/ui/src/features/canvas/layout/placementMemory.test.ts` (it has `moved()` at line 38 and the 20-import test at line 84): build 33 files with root files, plan, add one root file of size 20, call `planFromMemory`. Expect a plan (not null) and at most 3 moved. It fails now: `null`, or 11 moved after the fallback to `planCity`.

### Task 2: Give the overflow root file a place (AC: 1-4)
- [ ] Follow the decision below (option A). In `planFromMemory` replace the `return null` at line 421 for the center with the chosen way out.
- [ ] Keep `radialCityLayout.ts:97-105`, which needs `plan.districts.get(district)` for every plot; and the ground drawing, which reads `districtArcs`. Check how the plot is drawn when it lies outside its district's area, and fix that where the drawing reads it.

### Task 3: Verify (AC: 5-7)
- [ ] Determinism, second-import, 200-file tests; all four CI checks. A picture or description of the new file in a small city is in the PR.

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

## Deployment

UI only; no data change, no order. Stored placements stay valid under A and C.

## Dependencies
- None. 14-14 uses the same file (`placementMemory.ts`): do not run them in parallel.
