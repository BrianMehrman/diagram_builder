# Story 13.7: Coupling-Driven Proximity as the Placement Rule

Status: review

## Story

**ID:** 13-7
**Key:** 13-7-coupling-proximity-default
**Title:** Coupling-Driven Proximity as the Placement Rule
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-B: Deterministic Semantic Layout
**Priority:** HIGH - Makes position mean something ("layout communicates")

**As a** user,
**I want** strongly-coupled files/classes placed near each other within their district,
**So that** physical distance in the city reads as architectural distance in the code.

**Spec Reference:** `docs/specs/2026-07-07-one-world-two-skins-design.md` — Deterministic semantic placement

---

## Acceptance Criteria

> Changed on 2026-12-26 after measuring today's layout. Build it from `docs/specs/2026-12-26-deterministic-layout-plan.md`; where the tasks below differ, the plan counts.

- **AC-1:** The force-directed refinement is replaced: files are ordered by coupling and placed in rows across the ring, one plot per file, and no two plots overlap
- **AC-2:** Coupling weight = count of `imports` + `calls` edges between two file blocks (both directions summed)
- **AC-3:** On a generated repository the coupling distance (weight x distance in the order) is at most 0.8 of plain path order
- **AC-4:** Refinement is deterministic (uses 13-6 ordering + seeded PRNG) — double-run equality test stays green
- **AC-5:** The layout plans 5,000 files in under 1 second
- **AC-6:** All four CI checks pass
- **AC-7:** (added 2026-12-26 by the owner) The density slider works over its whole range, and plots never overlap at any setting

---

## Tasks/Subtasks

### Task 1: Wire refinement into the pipeline (AC: 1, 2)
- [x] Read current `proximityRefinement.ts` contract; extend weights to imports+calls if it only counts one
- [x] Call it unconditionally from the hierarchical layout after initial ring placement

### Task 2: Quality + determinism tests (AC: 3, 4)
- [x] Layout-quality test comparing coupled vs uncoupled mean distances on medium fixture
- [x] Re-run 13-6 determinism tests

### Task 3: Perf guard (AC: 5)
- [x] Time layout on medium fixture before/after; assert budget in test (skip-able in CI via env if flaky)

### Task 4: Verify (AC: 6)
- [x] All four CI checks

---

## Dev Notes

- Don't chase optimal graph layout — a single swap-based refinement pass that provably beats random adjacency is enough. YAGNI on simulated annealing.
- District membership (folder = district) is fixed BEFORE refinement; refinement only reorders within a district.

## Completion Notes (2026-12-26)

- **Order:** `couplingOrder.ts` counts imports and calls between files and swaps files until coupled ones are close. **Place:** `districtPlacement.ts` puts them in columns across the ring; every plot has a cell that it fits in at any angle, so nothing can overlap. The random refinement is deleted.
- **Density slider:** from 1 up all distances grow, as before. Below 1 it used to push plots into each other. Now the city gives up its spare room (`cityDensity.ts`): rings move in, and the columns of a folder spread over its whole arc, which keeps neighbors as far apart as they were. Tested at every step from 0.2 to 1 and at 1.1, 2 and 5, on ten repository shapes. **Limit:** plots keep their size, so the tightest city is 9-14% narrower than at 1, not five times.
- **Measured on this repository's packages at density 1:**

  | Package | Overlapping pairs, before and after | Radius, before and after | Tightest radius | Mean distance of coupled files in a folder, path order and coupling order |
  |---|---|---|---|---|
  | ui | 217 -> 0 | 215 -> 209 | 180 | 20.9 -> 14.0 |
  | parser | 74 -> 0 | 115 -> 153 | 131 | 13.6 -> 12.6 |
  | api | 44 -> 0 | 119 -> 160 | 140 | 18.2 -> 15.9 |
  | core | not measured -> 0 | 56 -> 98 | 89 | 13.5 -> 12.7 |

  The layout takes at most 7 ms on these. 5,000 files are planned in under a second.
- **Looked at from above** on a real import of `packages/parser/src`: folders are clear wedges, buildings are spread out instead of piled up.
- **AC-4:** there are no random numbers left in the layout.
- **Removed settings** of the engine that only tests used: `ringSpacing`, `arcPadding`, `districtGap`, `buildingSpacing`, `centerRadius`.
- **For 13-8:** new plots in a remembered city must keep the distance of their cells, `(cellOf(a) + cellOf(b)) / 2`, not just avoid overlap. The slider relies on it below 1.
- **Checks:** type-check, lint, format and build pass; 4,012 unit tests (26 live database tests skipped) and 109 Chromium tests pass. The conformance suite passes without edits.

**Files** (below `packages/ui/src/features/canvas/`): new `layout/engines/couplingOrder.ts`, `districtPlacement.ts`, `cityDensity.ts`, `externalZones.ts` (moved out of the engine), `radialCityLayout.placement.test.ts`, `layout/testing/plotInputs.ts`; rewritten `layout/engines/radialCityLayout.ts`; shortened `radialLayoutUtils.ts`, `blockLayoutUtils.ts`, `layout/index.ts`; changed `components/DensitySlider.tsx`; deleted `proximityRefinement.ts`, `entryPlots.ts` (its test is now `radialCityLayout.topFolder.test.ts`). Also `tests/e2e/buildings-on-plots.spec.ts` (moves the slider).

## Dependencies
- 13-6 (deterministic substrate to refine on)
