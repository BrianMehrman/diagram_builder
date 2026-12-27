# Story 13.6: Deterministic Layout Ordering

Status: review

## Story

**ID:** 13-6
**Key:** 13-6-deterministic-layout-ordering
**Title:** Deterministic Layout Ordering
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-B: Deterministic Semantic Layout
**Priority:** HIGH - "Same repo, same city" is the foundation of spatial memory

**As a** user,
**I want** the same repository to always produce the same city layout,
**So that** the world is memorable across sessions and shareable between people.

**Spec Reference:** `docs/specs/2026-07-07-one-world-two-skins-design.md` — Deterministic semantic placement

---

## Acceptance Criteria

> Changed on 2026-12-26 after measuring today's layout. Build it from `docs/specs/2026-12-26-deterministic-layout-plan.md`; where the tasks below differ, the plan counts.

- **AC-1:** All iteration over nodes and districts in the city layout uses a stable order: by path relative to the repository, then id, compared by character code; no dependence on input order or browser language
- **AC-2:** Any randomized placement (jitter, tie-breaking) uses a seeded PRNG keyed by node id — no `Math.random()` in layout code (`grep -rn "Math.random" packages/ui/src/features/canvas/layout packages/ui/src/features/canvas/layouts` is empty)
- **AC-3:** Tests: running the layout twice, with shuffled input, and on the same repository in another folder gives identical positions
- **AC-4:** E2E determinism check: import the same fixture repo twice → `window.__canvasStore` positions identical
- **AC-5:** All four CI checks pass

---

## Tasks/Subtasks

### Task 1: Audit ordering dependencies (AC: 1, 2)
- [x] Grep layout code for `Math.random`, `Object.keys`, `Map` iteration, `Set` iteration; list each placement-affecting site
- [x] Add `sortNodesForLayout(nodes)` utility (path-then-id comparator) and apply at every entry point

### Task 2: Seeded PRNG (AC: 2)
- [x] Add `seededRandom(key: string)` (mulberry32 or xorshift over a string hash) in layout utils with unit tests
- [x] Replace any `Math.random()` placement jitter

### Task 3: Determinism tests (AC: 3, 4)
- [x] Unit: double-run equality + input-shuffle invariance on fixture graph
- [x] E2E: double-import position equality via `window.__canvasStore`

### Task 4: Verify (AC: 5)
- [x] All four CI checks

---

## Dev Notes

- Node positions come from the layout step (parser emits 0,0,0) — determinism work is entirely UI/layout-side; no parser changes.
- Sorting must happen before district assignment AND before within-block placement — both affect final coordinates.

## Completion Notes (2026-12-26)

- **Causes:** plots were nudged with random numbers seeded from node ids, which contain the import folder; several loops followed the order of the input; `localeCompare` depends on the browser language. There was no `Math.random` in the layout.
- **Now:** nodes are sorted once, by path relative to the repository and then id, by character code. Folder names and seeds are relative too, so ground labels no longer show the local folder.
- **Ring rule:** the ring of a file is the number of folders it is in. It was counted from the shallowest file, so one new top-level file could move every ring. A repository with everything below `src/` now has an empty center. Depths without files get no ring.
- **Done here instead of in 13-7: one plot per file, also in folders with 1-3 files** (approved decision 3). With the new ring rule more small folders are on rings, where merged plots hid files without classes or functions; the conformance suite (13-5) caught it. `createCompoundBlock`, `isMerged` and `isCompound` are deleted.
- **Measured on real imports:** nodes that move, before and after:

  | Package | Shuffled input | Another folder | Overlapping plot pairs | Radius |
  |---|---|---|---|---|
  | ui | 97% -> 0% | 97% -> 0% | 208 -> 217 | 215 -> 215 |
  | parser | 87% -> 0% | 87% -> 0% | 63 -> 74 | 115 -> 115 |
  | api | 81% -> 0% | 81% -> 0% | 58 -> 44 | 119 -> 119 |

  The overlaps are left for 13-7.
- **`seededRandom`** is not used by the layout yet: 13-9 needs it, with `relativeId` as key. The old `hashSeed` goes away with the refinement in 13-7.
- **Tests changed to the new rules:** in `radialCityLayout.test.ts` three tests took the ring from `properties.depth`, which the API never sends, and now use paths; the compound-plot tests there and in `smogDistricts.test.ts` now expect one plot per file.
- **Browser test:** `same-city.spec.ts` imports one repository from two folders and compares all positions. It fails when the seed is made from full ids again.
- **Checks:** type-check, lint, format and build pass; 3,967 unit tests (26 live database tests skipped) and 109 Chromium tests pass.

**Files, new:** `layout/engines/layoutKeys.ts`, `layout/seededRandom.ts`, each with a test; `layout/engines/radialCityLayout.determinism.test.ts`; `tests/e2e/same-city.spec.ts`.
**Files, changed** (below `packages/ui/src/features/canvas/`, some with their tests): `layout/engines/radialCityLayout.ts`, `blockLayoutUtils.ts`, `entryPlots.ts`; `layout/index.ts`, `layout/types.ts`; `components/FilePlots.tsx`, `FileBlock.tsx`, `atmosphere/smogUtils.ts`; `layouts/city/cityViewTestUtils.ts`.

## Dependencies
- 13-4 (single canonical rendering path)
