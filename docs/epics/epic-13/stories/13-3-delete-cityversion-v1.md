# Story 13.3: Delete cityVersion v1 Rendering Paths

Status: review

## Story

**ID:** 13-3
**Key:** 13-3-delete-cityversion-v1
**Title:** Delete cityVersion v1 Rendering Paths
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-A: Skin Seam
**Priority:** HIGH - Removes a whole state axis before the skin seam is cut

**As a** developer,
**I want** the `cityVersion` v1/v2 axis removed with v2 as the only city,
**So that** the skin extraction (13-4) has one rendering path to move, not two.

**Spec Reference:** `docs/specs/2026-07-07-one-world-two-skins-design.md` — Store changes

---

## Acceptance Criteria

- **AC-1:** `citySettings.cityVersion` removed from the canvas store (field, default, setter action)
- **AC-2:** All v1 branches removed; v2 behavior is unconditional in: `CityView.tsx` (ground opacity + underground layer), `CityBlocks.tsx` (flat rendering path at ~line 179), `CitySky.tsx`, `useCityFiltering.ts`, `LayerToggle.tsx`
- **AC-3:** v1-only component `UndergroundLayer` deleted along with its tests (v2 `CityUnderground` remains)
- **AC-4:** `cityVersion` removed from `visualization/types.ts`
- **AC-5:** Epic 10-1 CityView interaction regression suite passes unchanged (v2 assertions); v1-specific tests deleted
- **AC-6:** All four CI checks pass; no `cityVersion` references remain (`grep -rn cityVersion packages/ui/src` is empty)

---

## Tasks/Subtasks

### Task 1: Remove store + types axis (AC: 1, 4)
- [x] Remove `cityVersion` from `store.ts` (interface line ~89, default line ~253, setter line ~437) and `visualization/types.ts:14`

### Task 2: Remove component branches (AC: 2, 3)
- [x] `CityView.tsx`: ground opacity always `computeUndergroundGroundOpacity(undergroundVisible)`; remove `UndergroundLayer` branch, keep `CityUnderground`
- [x] `CityBlocks.tsx`: delete the `!isV2` flat path; drop `isV2` gating
- [x] `CitySky.tsx`, `useCityFiltering.ts`: keep v2 branch bodies, remove conditionals
- [x] `LayerToggle.tsx`: remove v1/v2 toggle UI, keep v2 controls
- [x] Delete `layouts/city/UndergroundLayer.tsx` (+ test file)

### Task 3: Tests + verify (AC: 5, 6)
- [x] Update/delete tests referencing `cityVersion`; run the CityView interaction suite
- [x] `grep -rn cityVersion packages/ui/src` returns nothing; run all four CI checks

---

## Dev Notes

- Behavior change for users who had v1 selected: they get v2. This is intended — v2 has been the default since Epic 10 closed.
- If `computeGroundOpacity` in `undergroundUtils.ts` becomes unreferenced after this story, delete it too (check with grep first).

## Completion Notes (2026-12-26)

- **AC-1 to AC-4, met.** `cityVersion` and `setCityVersion` are gone; the v2 code runs without a condition.
- **AC-5, met with one exception.** The CityView suite (rewritten in 13-16) passes without assertion changes. One of its tests was deleted: `ignores the old underground mode flag`, because the flag no longer exists.
- **AC-6, met.** Type-check, lint, format and build pass; no `cityVersion` is left in `packages/ui/src`.
- **The U key now shows and hides the underground pipes** (decided by Brian), like the Underground button in the panel. Before, it announced "Underground mode ON" and drew nothing. The message is now "Underground pipes ON" or "OFF". Like the other keys, it does nothing while a side panel or dialog is open.
- **Also removed, because only v1 used it:** `CityEdge`, `DependencyTunnel`, `TunnelJunction`, `ClusterBuilding`, `clusterUtils`, `undergroundUtils`, `tunnelEnhancedUtils`, the clusters in `useCityFiltering`, and from the store `isUndergroundMode`, `toggleUnderground`, `showFlowAnimation` and `visibleLayers.underground`. `DependencyLegend` went too: its colors and "thickness" described the v1 tunnels, not the pipes.
- **Grouping large districts into one building at a distance** was already switched off in v1 and never existed in v2. Its code is removed; Git history has it.

**Checks:** 3,912 unit tests pass (UI 2,149, down from 2,208: tests of deleted code went, three for the U key came). All 106 existing Chromium tests pass, and so does the new `underground-key.spec.ts` (6 of 6 repeats), which fails if the key only shows its message. The 26 live Neo4j tests were not run: nothing in the API changed.

**Files:** `store.ts`, `Canvas3D.tsx`, `views/index.ts`, `visualization/types.ts`, `components/LayerToggle.tsx`, `CityView.tsx`, `CityBlocks.tsx`, `CitySky.tsx`, `CityDistricts.tsx`, `useCityFiltering.ts`, `useCityLayout.ts` and their tests; `useGlobalKeyboardShortcuts.ts` and its test; `tests/e2e/underground-key.spec.ts` (new); `packages/ui/README.md`; the deleted files above.

## Dependencies
- 13-1
