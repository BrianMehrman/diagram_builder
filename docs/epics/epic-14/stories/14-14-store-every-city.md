# Story 14.14: Every City Can Be Stored

Status: review

## Story

**ID:** 14-14
**Key:** 14-14-store-every-city
**Title:** Every City Can Be Stored
**Epic:** Epic 14 - Semantic Code Intelligence
**Phase:** Epic 14-D: Follow-ups from the Epic 13 review
**Priority:** LOW - 4 of 2,000 random cities; very large repositories

**As a** user,
**I want** the city of every import to be remembered, or to be told clearly when it cannot be,
**So that** everybody in the workspace sees the same city and the next import continues from it.

**Source:** Epic 13 independent review, finding 6 (low). **Proved** by the reviewer: 4 of 2,000 random cities are never stored, because `ringFor` measures a folder in another order than `placeFolder` places it. Extremely large cities are not stored either (limits). The writer has **not** reproduced the 4 of 2,000: only the cause below was traced by reading.

---

## What is stored, and when it is dropped (code, 2026-12-29)

- The city is saved once per repository by `useSavePlacement` (`layouts/city/placementSync.ts:37-67`). It is dropped without a save when `JSON.stringify(city)` is above `MAX_BYTES = 900_000` (lines 17, 52-56; only a `console.warn`).
- Then the server checks it: `api/src/validation/placement-schema.ts`: at most `MAX_ROWS = 20_000` rows per list (line 11), and numbers within `PLACEMENT_LIMITS` of `core/src/layout/placement.ts` (distance 20,000; angle 6.3). A violation is a 400, logged by the UI, never retried. (The UI also checks the same limits when it reads a placement: `parsePlacement`, `placementMemory.ts:83-119`.)
- The body limit for this route is 1 MB (`api/src/index.ts:32`).
- `ringFor` (`layout/placementMemory.ts:437-458`) decides where a **new folder** goes in a remembered city. It measures the folder with `placeFolder(files, new Map(), ...)` (line 448): an **empty coupling** and the files in key order. The folder is then really placed at lines 428-430 with `placeFolder(members, coupling, ...)`, which orders files by coupling (`inCouplingOrder`, `districtPlacement.ts:80`) and so makes other columns and another arc length (`lengthWithRoom`, line 142). The check `area.arcEnd <= 2π - MAX_FOLDER_GAP` (line 450) is made on the measured arc, not the placed one. So a folder can end after the full circle. An arc above 6.3 is refused by the schema (`arc`, `placement-schema.ts:18`) and by `parsePlacement`; the city is never stored, and every open plans it again.
- `fitRing` (line 193) also measures with the order of the given files (the same function is used in `ringFor` line 456 with `[files]` unsorted by coupling), and `planCity` (line 215) does not have this problem since it measures and places with the same ordered list.

**Not traced:** whether this is the only cause of the 4 in 2,000. The first task is the test that finds out.

---

## Acceptance Criteria

- **AC-1:** For 2,000 seeded random cities (fixed seeds, using `layout/seededRandom.ts`; the same sort of generator the reviewer used), each planned and then changed by adding 1 to 3 new folders with `planFromMemory`: 0 of the 2,000 results are refused by `parsePlacement`, and 0 are refused by `placementSchema`. Today the reviewer saw 4. The test lists the seeds that fail, so a failure is reproducible.
- **AC-2:** `ringFor` measures and places in the same order: the folder gets the arc that it needs, and no district ends after `2π` (test: every `arcEnd <= 2π`, for the 2,000 cities).
- **AC-3:** A city whose placement is above 900,000 bytes (about 11,000 files) is not stored, and the app shows one visible notice that this city is too large to remember. The limits stay as they are.
- **AC-4:** A failed save (400 because of the limits) is reported once in the console with the reason, and not tried again (this is 14-12's retry rule: no retry after 400).
- **AC-5:** A stored city is read back equal to what was saved: `parsePlacement(JSON.parse(JSON.stringify(toPlacement(plan)))) ` is not null for every city of AC-1.
- **AC-6:** All four CI checks pass.

---

## Tasks/Subtasks

### Task 1: Failing test first (AC: 1, 5)
- [x] `packages/ui/src/features/canvas/layout/placementMemory.test.ts` is 100+ lines already: put the 2,000-city test in a new file `layout/placementMemory.limits.test.ts`. Print the failing seeds. It must fail on the current code. If it finds none (0 of 2,000), say so in the story: the finding is then different from the review text, and stop and report.

### Task 2: Measure as you place (AC: 1, 2)
- [x] In `ringFor` pass the real `coupling` to the measuring `placeFolder` call (and give `fitRing` the ordered files), or place first and move the folder to a new ring when the placed arc does not fit (simplest, correct by construction). Keep `ringFor` returning what `planFromMemory` expects (lines 427-431).

### Task 3: Large cities (AC: 3, 4)
- [x] Show the notice (option A below).

### Task 4: Verify (AC: 5, 6)
- [x] Round-trip test; the existing 13-8 tests; all four CI checks.

---

## Dev Notes

- Files: `layout/placementMemory.ts` (458 lines; put a new helper in a new file if it grows more than 40 lines), `layout/engines/districtPlacement.ts`, `layouts/city/placementSync.ts`, `api/src/validation/placement-schema.ts`, `core/src/layout/placement.ts`.
- `store.ts` is at exactly 500 lines: do not add the notice there. A notice for a city that cannot be stored goes into a small component or an existing message path of the canvas, not into the store file.
- Do not change the meaning of the stored numbers (that would need `PLACEMENT_VERSION` 3 and plans every stored city again).

### Out of scope
- The retry of failed saves and the server checks (14-12).
- Moving files in a stored city (14-13).
- A new compact storage format.

### Decision (owner)
**Decided by the owner on 2026-12-29:** option A, keep the limits and show a notice.

What should happen to a city that does not fit the stored limits (above 900,000 bytes, 20,000 rows or 20,000 units of distance)?
- **A (recommended):** keep the limits; show one visible line (for example in the status area) saying that this city is too large to remember, so the next import will be planned again. Cheap, no API change, honest.
- **B:** raise the limits: the body limit (`index.ts:32`), `MAX_ROWS` and `MAX_BYTES`. This is an API change: the API must be deployed first, and a larger body limit before sign-in is the 14-12 problem, so only after 14-12.
- **C:** a more compact stored form. Needs `PLACEMENT_VERSION` 3: every stored city is planned once more.

## Deployment

A: UI only. B: API (and core) first, then UI. C: both, same order, and the one-time re-plan is said in the PR.

## Dependencies
- After 14-12 if B is chosen. Do not run in parallel with 14-13 (same file).

---

## Dev Agent Record

### Completion Notes (2026-12-29)

- **Test first.** `layout/placementMemory.limits.test.ts`: 2,000 seeded cities (`seededRandom`, key `limits-<seed>`): 0-20 top files, 2-14 folders on rings 1-3, 1-60 files each, sizes 4-20, random coupling (80% inside a folder, 20% across), then 1-3 new folders of 1-200 files (never more new files than old, or it is another city) with coupling to old files. On the unchanged code: **236 of 2,000 fail** (205: `arcEnd` above 6.3, refused by `parsePlacement` and the schema; 31: a district ends between 2π and 6.3, accepted but past the circle). Seeds begin 2, 10, 12, 16, 19, 23, 24, 35, 41, 46, ... (all ids of the failing districts are new folders `new*`). The reviewer's 4 of 2,000 used a milder generator; this one is harsher (large new folders).
- **Cause confirmed:** `ringFor` measured a new folder with an empty coupling (behind the last folder) and, on a new ring, `fitRing` measured it in key order, while `placeFolder` places it in coupling order. Other columns, another arc length. No other cause: after the fix 0 of 2,000 fail on all five checks, so no failing seed had another cause.
- **Fix:** `ringFor` takes the real `coupling`, measures with it, and `fitRing` gets `inCouplingOrder(files, coupling)` (now exported). Measuring and placing are the same call, so the arc is the one that was checked.
- **Notice (option A):** `placementSync.ts` now asks `findStoreProblem` (new `placementLimits.ts`: rows above 20,000, distance/angle/shape by the shared core check, bytes above 900,000). If it finds a problem: one `console.warn` with the reason, and one warning toast through the existing `useToastStore` (shown by the `ToastProvider` in `App.tsx`). Once per repository, as the save is attempted once (`savedForRef`). Nothing in `store.ts`. No API change, no `PLACEMENT_VERSION` change, stored numbers mean the same.
- **AC-4:** a test pins that a 400 is reported once in the console with its reason and not tried again (the retry rule is 14-12's, unchanged).
- **API check without a package dependency:** the UI cannot import the API. `placementSchema` uses `findPlacementProblem` of `@diagram-builder/core` for ranges, so the test uses it too; the row limit (`MAX_ROWS` 20,000, API only) is repeated in `placementLimits.ts` with a comment. If the API changes `MAX_ROWS`, that copy must change. The zod schema itself is not run from the UI test.
- **Run time:** the 2,000-city file takes about 1.3 s (generation + 5 checks); the full UI suite about 25 s.

### Checks

`npm run type-check` and `npm run lint` pass; `npm test` passes (237 files, 3,022 tests). `npm run format:check` lists only untracked files that are not part of this story (`.obsidian/*`, `tests/e2e/tmp-probe.spec.ts`); all changed files are formatted.

### File List

- `packages/ui/src/features/canvas/layout/placementMemory.ts`
- `packages/ui/src/features/canvas/layout/engines/districtPlacement.ts` (exports `inCouplingOrder`)
- `packages/ui/src/features/canvas/layout/placementMemory.limits.test.ts` (new)
- `packages/ui/src/features/canvas/layouts/city/placementLimits.ts` (new)
- `packages/ui/src/features/canvas/layouts/city/placementLimits.test.ts` (new)
- `packages/ui/src/features/canvas/layouts/city/placementSync.ts`
- `packages/ui/src/features/canvas/layouts/city/placementSync.test.ts`
- `docs/epics/epic-14/stories/14-14-store-every-city.md`
- `docs/sprints/sprint-status.yaml`
