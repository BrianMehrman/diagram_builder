# Story 14.15: Files With Thousands of Things Stay Readable

Status: review

## Story

**ID:** 14-15
**Key:** 14-15-huge-files-stay-readable
**Title:** Files With Thousands of Things Stay Readable
**Epic:** Epic 14 - Semantic Code Intelligence
**Phase:** Epic 14-D: Follow-ups from the Epic 13 review
**Priority:** LOW - Generated code and constant tables; rare

**As a** user who imports a repository with a generated file,
**I want** a file with thousands of constants to show them without overlap, and a structure with thousands of methods not to draw thousands of rooms,
**So that** the city stays readable and fast.

**Source:** Epic 13 independent review, finding 8 (low). Two parts: (a) **proved** by the reviewer: thousands of constants in one file overlap on their plot. (b) **read only**: an interface with thousands of methods would draw as many rooms. The writer read the code for both; nothing was run, and the numbers marked "derived" are from the code, not measured.

---

## Cause, as traced in the code (2026-12-29)

**(a) Constants overlap.**
- `calculateBlockFootprint` (`layout/engines/blockLayoutUtils.ts:11-27`) gives a file plot the size `clamp(ceil(sqrt(weightedCount)) * 2 + 2, 4, 20)`. The cap is 20 (line 24).
- `placeChildrenInGrid` (line 35) puts the children in a `ceil(sqrt(n))` by `ceil(sqrt(n))` grid inside that footprint (`radialCityLayout.ts:106`). Each cell is `20 / ceil(sqrt(n))` wide.
- A constant is drawn at a fixed size taken from `getBuildingConfig` (`components/buildings/SmallBuildings.tsx:99`); the base building width is `BUILDING_WIDTH = 2` (`views/heightUtils.ts:5`). Cells smaller than that overlap: **derived** from this, more than about 100 children (10 by 10 cells of 2) in a plot of 20. With 2,000 constants the grid is 45 by 45 and a cell is about 0.44 wide.

**(b) Thousands of rooms.**
- `hasInterior` (`interior/interiorStructures.ts:22-25`) says classes and interfaces have an interior. `interiorStructures` (line 33) takes every method of the structure (`methodIndex.ts:22-28`; `insideMethods.ts:29-39` also makes one entry per name of an interface that has no method nodes).
- `ArchitectInterior` (`components/buildings/ArchitectInterior.tsx:27-30`) calls `layoutRooms(methods.length, ...)` (`roomLayout.ts:33`) and draws one room per method; `GardenerInterior` (`skins/gardener/GardenerInterior.tsx:103-117`) draws one clump per method. `InteriorHost` limits the **number of structures** (12), not the number of rooms in one.
- The same is true for a **class** with thousands of methods, not only an interface.

---

## Acceptance Criteria

- **AC-1:** A file with 2,000 constants: no two constants of its plot overlap (the distance between the centers of any two is at least the drawn width of a constant). The test fails on the current code (cell 0.44).
- **AC-2:** A file with 50 constants and a file with 100 children keep exactly the same plot size and the same child positions as now (golden numbers in a test), so stored cities do not change for normal files.
- **AC-3:** A file with 10,000 children gets a plot no larger than 130 units, and the layout of the city finishes in under 1 s on the machine of the test run (record the time).
- **AC-4:** An interior (either skin) draws at most 100 rooms or clumps for a structure with 5,000 methods, plus one marker that says how many more there are (for example "+4,900 methods"). The public methods come first (the order of `sortMethodsByVisibility`).
- **AC-5:** For a structure with 5,000 methods, the draw calls of its interior are measured before and after, in the story (note the method, as in 13-20; software rendering is fine if said).
- **AC-6:** The details panel and the method list (story 14-1) still list **all** methods; only the 3D interior is limited.
- **AC-7:** A structure with 100 or fewer methods looks the same as before (existing interior tests and conformance tests pass unchanged).
- **AC-8:** All four CI checks pass.

---

## Tasks/Subtasks

### Task 1: Failing tests first (AC: 1, 4)
- [x] `layout/engines/blockLayoutUtils.test.ts`: 2,000 constants, no overlap (fails now).
- [x] `interior/interiorStructures.test.ts`: a class with 5,000 methods gives at most 100 entries and a count of the rest (fails now: 5,000). Also `skins/skinInterior.test.tsx`: the count of rooms drawn in each skin.

### Task 2: Plot size for many children (AC: 1-3)
- [x] `blockLayoutUtils.ts:24`: keep the formula up to the old cap; above 100 children let the footprint grow so that each cell is at least `BUILDING_WIDTH` plus a gap, up to 130 units. Keep the file under 500 lines (it is 131).
- [x] Check `planFromMemory`: a file whose plot grows is treated as grown (`hasGrown`, `placementMemory.ts` around line 380) and gets a new place; with the change that is true only for files above 100 children. Note it in the PR.

### Task 3: Rooms per interior (AC: 4-7)
- [x] Put the limit in one place, `interior/interiorStructures.ts:33-41` (or `insideMethods.ts`), so both skins get it: `methods` is cut at 100, and the structure gets a `hiddenCount`. Add the field to `InteriorStructure` and to `SkinInteriorProps` (`skins/types.ts`) and draw the marker in both skins. Do not touch `store.ts` (500 lines).
- [x] Measure draw calls (AC-5).

### Task 4: Verify (AC: 8)
- [x] The 13-14 interior and conformance tests; the E2E `tests/e2e/interiors.spec.ts`; all four CI checks.

---

## Dev Notes

- Constants are `variable` nodes (`smallBuildingKind`, `components/buildings/smallBuildingUtils.ts:17`); they are drawn in batches (`SmallBuildings.tsx`), so the cost of 2,000 is draw calls, not meshes: the overlap is the defect, not speed.
- The 100-room limit is a recommendation. A class with 100 methods already has 100 floors; at that point each room is thin.
- Stored cities: only files above about 100 children change size. No `PLACEMENT_VERSION` change is needed; if the owner prefers a clean rule for all files, that is a version bump (14-14 option C).

### Out of scope
- Drawing 10,000 constants one by one at full quality (see the decision).
- Level of detail by distance for rooms (13-15 has the camera scaling).
- Changes to the method list or the details panel.

### Decision (owner)
**Decided by the owner on 2026-12-29:** option A, up to 130 units and then a count marker; at most 100 rooms per interior.

How big may a file's plot become?
- **A (recommended):** grow the plot with the number of children up to 130 units wide (about 2,700 constants without overlap, derived: 52 by 52 cells of 2.5). Above that, draw only the first 2,700 and show a count marker, as for rooms. Normal files do not change.
- **B:** keep the cap of 20 and draw only the first 100 children, with a count marker. Nothing grows, but constants are hidden.
- **C:** grow without a cap. Rings would become very wide for one generated file.

## Dev Agent Record

### Completion Notes (2026-12-29)

**Plots (AC-1 to AC-3).** Up to 100 children nothing changes (golden sizes and places in a test that passed on the old code). Above 100 the plot gets cells of 2.5, up to 130 wide: 52 by 52 = 2,704 children. A file with more draws 2,704 and shows a marker, for example "+296 more in this file". Constants are left out before classes and functions. What is not drawn has the place of its file, so edges, search and the mini map lead there; indicators do not mark it. A city with a file of 10,000 children is laid out in well under a second (limit in the test).
- **A constant is drawn 1 wide** (`CRATE_SIZE`), not 2 as the story says, so they overlapped above 400, not 100. The rule of the decision (2.5 above 100) is kept.
- **Not in the story:** `Ground.isFree` (`placementMemory.ts`) compared a plot only with those in the next grid cells of 30, enough for plots of 20. A new file could be put on top of a large plot (seen in a failing test). It now looks as far as the widest cell on that ground reaches. The test helper `overlapsIn` had the same limit of 20.
- **Stored cities:** a file above 100 children counts as grown at the next plan and gets a new place, once. When its folder has no room, the whole folder goes outside, as for any folder that is too full. **Say this in the PR.**

**Rooms (AC-4 to AC-7).** `interiorStructures` keeps the first 100 methods, public first, and a `hiddenCount`; both skins draw a marker above the last one ("+4,900 methods"). Rooms stay on the floor of their own band (the floors are those of all methods), so the flight to a method still ends at the right height. A flight to a method above the first 100 ends where its room would be, and there is no room. The details panel and the method list read the full index and are unchanged.

**Draw calls (AC-5)**, the draw counter of the app in Chromium with software rendering, a class with 5,000 methods, looking up along it ("before" is the same code with the limit off). `tests/e2e/huge-files.spec.ts` keeps a smaller version, with 1,000 methods, so that it also passes in a busy run:

| Skin | Before | After |
| --- | --- | --- |
| Architect | 25,001 | 503 |
| Gardener | 20,004 | 406 |

The new tests failed before the change. Seen on screen in both skins: the constants, the rooms and both markers.

**Limits:** the building or tree itself still has a floor or a clump of leaves for each of the 5,000 methods (instanced, so few draw calls), and is 10,000 high.

**Checks:** type-check and lint pass; `format:check` lists only five untracked files that are not part of this story. Unit tests: ui 3,077, api 692, parser 668, core 507, cli 65. All 147 Chromium tests pass (without the untracked `tmp-probe.spec.ts`).

### File List

New: `components/labels/MoreLabel.tsx`, `layout/engines/radialCityLayout.huge.test.ts`, `skins/skinHugeFile.test.tsx` (all in `packages/ui/src/features/canvas`), `tests/e2e/huge-files.spec.ts`
Changed, in `packages/ui/src/features/canvas`: `layout/engines/blockLayoutUtils.ts` and its test, `layout/engines/radialCityLayout.ts`, `layout/placementMemory.ts`, `layout/types.ts`, `layout/testing/plotInputs.ts`, `interior/interiorStructures.ts` and its test, `skins/types.ts`, `skins/skinInterior.test.tsx`, `skins/gardener/GardenerInterior.tsx`, `skins/gardener/plantGrowth.ts`, `components/buildings/ArchitectInterior.tsx`, `components/FilePlots.tsx`, `layouts/city/InteriorHost.tsx`, `layouts/city/useIndicators.ts`
Changed: `docs/sprints/sprint-status.yaml`, this file

## Deployment

UI only; no data, no order. Stored cities stay valid (see the note on grown files).

## Dependencies
- None. Interior change touches the same files as 13-14/13-15 (done) and 14-1 only reads the method list.
