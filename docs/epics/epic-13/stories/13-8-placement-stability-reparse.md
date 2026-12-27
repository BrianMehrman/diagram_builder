# Story 13.8: Placement Stability Across Re-Parses

Status: review

## Story

**ID:** 13-8
**Key:** 13-8-placement-stability-reparse
**Title:** Placement Stability Across Re-Parses
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-B: Deterministic Semantic Layout
**Priority:** MEDIUM - Keeps the city memorable as code evolves

**As a** user re-importing a codebase after changes,
**I want** unchanged files/classes to keep their previous positions,
**So that** my spatial memory of the city survives code evolution.

**Spec Reference:** `docs/specs/2026-07-07-one-world-two-skins-design.md` — Deterministic semantic placement / stable across re-parses

---

## Acceptance Criteria

> Changed on 2026-12-26 after measuring today's layout. Build it from `docs/specs/2026-12-26-deterministic-layout-plan.md`; where the tasks below differ, the plan counts.

- **AC-1:** Placements are stored on the server by workspace, source and branch, keyed by path relative to the repository, so everyone who opens an import sees the same city
- **AC-2:** On layout, nodes present in memory keep their district and block slot; only new/removed nodes trigger local reflow within affected blocks
- **AC-3:** Adding one new file to a generated repository of 200 files moves at most 10% of the existing node positions
- **AC-4:** Deleting placement memory (or a schema version bump) falls back cleanly to fresh deterministic layout — no errors, no mixed state
- **AC-5:** A placement is at most 900 KB and the newest 5 per source are kept; damaged data gives a fresh city without an error
- **AC-6:** All four CI checks pass

---

## Tasks/Subtasks

- [x] `layout/placementMemory.ts`: store a plan, check stored data, build a city from an earlier one (AC: 2, 3, 4, 5)
- [x] Layout: takes `memory`, returns the plan before density; folder colors by name (AC: 2)
- [x] API: `GET` and `PUT /api/graph/:repoId/placement`, `Placement` node, newest 5 per source, deleted with the workspace (AC: 1, 5)
- [x] UI: load with the graph, save once, continue with the stored city (AC: 1, 4)
- [x] Browser test: import, add a file, import again, open in a second tab (AC: 1, 2)
- [x] All checks (AC: 6)

---

## Dev Agent Record

### Completion Notes (2026-12-26)

- The first placement saved for an import is kept. Someone who saves later gets the stored one back and sees that city. Only a higher `PLACEMENT_VERSION` replaces it.
- An import without its own placement starts from the newest earlier import of the same workspace, source and branch.
- When loading fails, the city is planned from nothing and **nothing is saved**, so a network problem cannot replace a remembered city.
- Different from the plan: plots of files without a folder of their own are stored too. A new file never needs to be left out, and the code is simpler.
- A city above 900 KB (about 11,000 files) is not stored; the browser logs a warning.
- Found with a real Neo4j: simultaneous saves ended in a deadlock error. `runWriteQuery` lets the driver retry.
- The same positions are not published again to the store. Otherwise the camera would jump to the overview right after the first save.

**One new file with six functions, added to each folder in turn; share of the existing nodes that move:**

| Package | Planned from nothing, median / worst | From memory, worst |
| --- | --- | --- |
| ui | 31% / 96% | 0% |
| parser | 3% / 97% | 0% |
| api | 11% / 92% | 0% |
| core | 100% / 100% | 0% |

No overlapping plots in any of them. Stored size: 2 to 32 KB.

**Checks:** type-check, lint, build; unit tests ui 2,303, api 602, parser 636, core 477, cli 65; live tests with a throwaway Neo4j; 110 Chromium tests. The new browser test fails when the memory is switched off. `rate-limit.test.ts` failed once while six jobs ran at the same time, then passed 5 of 5; its cause is not proven. It does not use `startTestServer`, whose comment describes a macOS port problem that would explain it.

**Seen in a real import:** search, a click in the file tree of the minimap, Home, x-ray, wires, pipes and basic3d go to or draw the right place. Not confirmed by eye: smog and cranes, which are hard to see from the distance where the whole city fits.

**Reported, not changed:**
- The 3D view of the minimap is empty: its camera has a fixed position and does not look at the city. Not changed by this epic.
- Level of detail: the whole `ui` city is seen from more than 200 units away, so it opens at level 1, where smog and cranes are never shown.

### File List

New: `packages/ui/src/features/canvas/layout/placementMemory.ts`, `packages/ui/src/features/canvas/layouts/city/placementSync.ts`, `packages/api/src/services/placement-service.ts`, `packages/api/src/validation/placement-schema.ts`, their tests, `packages/api/src/routes/placement.test.ts`, `tests/e2e/stable-city.spec.ts`

Changed: `radialCityLayout.ts`, `districtPlacement.ts`, `cityDensity.ts`, `districtGroundUtils.ts`, `CityBlocks.tsx`, `CityDistricts.tsx`, `CityView.tsx`, `useCityLayout.ts`, `store.ts`, `endpoints.ts`, `WorkspacePage.tsx` (UI); `routes/graph.ts`, `index.ts`, `error-handler.ts`, `init-db.ts`, `query-utils.ts`, `workspace-service.ts` (API)

### Deployment

The API must restart: it has new routes, and creates the constraint and index for `Placement` at start. No new settings. An older API gives a city without memory, not an error.

---

## Dependencies
- 13-6, 13-7 (stable base layout to remember)
