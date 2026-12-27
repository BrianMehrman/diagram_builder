# Story 13.11: Gardener Indicators (Equal-Citizen Data Facts)

Status: review

## Story

**ID:** 13-11
**Key:** 13-11-gardener-indicators
**Title:** Gardener Indicators — Churn, Deprecation, Coverage, Complexity, Exports
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-C: Gardener Skin
**Priority:** MEDIUM - Completes "no data fact is second-class"

**As a** user,
**I want** every atmospheric/metadata indicator from the city to have an organic equivalent,
**So that** switching skins never loses information.

**Spec Reference:** `docs/specs/2026-07-07-one-world-two-skins-design.md` — Semantic mapping table
**Visual Reference:** `docs/mockups/one-world-two-skins.html`

---

## Acceptance Criteria

- **AC-1:** Indicator parity, driven by the SAME data sources and thresholds as the city versions (extract shared threshold logic where it is component-local):
  - churn (crane) → bright new-growth leaf tint
  - deprecated (striped overlay) → bare gray branches (no canopy)
  - test coverage (lit windows) → fireflies point cloud
  - complexity hotspot (smog) → blighted/withered canopy colors
  - export (rooftop sign) → fruit spheres
- **Data fields (as built in Epic 12.5, story 12.5-7; read from `node.metadata.properties`):**
  churn = `changeCount` (commits touching the file, from Git history), test coverage = `testCoverage`
  (0-100, from an lcov report), deprecated = `isDeprecated`, export = `isExported`, complexity =
  `metadata.complexity`. There is no field called `churn`. A field that is absent means "unknown"
  (no history, no report, or an import made before the field existed) and must draw nothing, not
  0 or false. Coverage and churn belong to the file; its classes and functions carry the same values.
- **AC-2:** All indicators respect `atmosphereOverlays` store toggles exactly as the city does; zero geometry cost when toggled off (same guarantee Epic 10-22 made)
- **AC-3:** Indicators are data-graceful: missing metrics render a plain healthy tree — no errors, no misleading defaults (matches city behavior)
- **AC-4:** `GardenerAtmosphere` orchestrator registered; the last Architect-slot alias is removed — gardener skin is fully self-rendered
- **AC-5:** Full conformance harness passes for both skins
- **AC-6:** Unit tests per indicator: threshold trigger, toggle gating, missing-data fallback
- **AC-7:** All four CI checks pass

---

## Tasks/Subtasks

### Task 1: Extract shared indicator thresholds (AC: 1, 3)
- [x] Use the field names under "Data fields" in AC-1 (`changeCount`, `testCoverage`, `isDeprecated`, `isExported`); the crane threshold is in `craneUtils.ts`, the smog threshold in `smogUtils.ts`
- [x] Locate the churn/complexity/coverage threshold logic used by CityAtmosphere (e.g. 75th-percentile smog rule); extract to shared pure functions if component-local

### Task 2: Indicator implementations (AC: 1, 2, 3, 6)
- [x] New-growth tint (leaf color swap in `treeGeometry`), bare-branch mode, fireflies `Points` cloud, blight palette, fruit spheres — each behind its `atmosphereOverlays` flag

### Task 3: Orchestrator + registry completion (AC: 4, 5)
- [x] `GardenerAtmosphere`; remove final alias; run full harness both skins

### Task 4: Verify (AC: 7)
- [x] All four CI checks

---

## Dev Notes

- Seeds come from `relativeId` (`layout/engines/layoutKeys.ts`), not from the node id: ids contain the folder of the import, which is a new one each time for a Git repository.
- Deprecated-tree interaction with 13-9: bare mode must override canopy density (a deprecated class with 20 methods is still bare — deprecation wins, mirroring how stripes cover any building).
- Fireflies: one `Points` object per tree, positions seeded per node id; do NOT animate (vision doc principle: static, calm).

## Dev Agent Record

### Completion Notes (2026-12-27)

- **One rule for both skins:** `useIndicators` decides what is marked (from LOD 3, by toggle, only with data). The city and the garden only draw it differently. The smog rule moved from `SmogOverlay` to `smogUtils`.
- **New growth, bare and blight** change the colors and leaves of the plants, so they are drawn by `GardenerStructures`, not `GardenerAtmosphere`. They need no extra draw calls. How plants grow is worked out apart from this, so crossing LOD 3 does not grow them again.
- **Fireflies** are one `Points` object for the whole garden instead of one per tree (as in the dev note): one draw call. Their number follows the city's glow, so 30% coverage or less has none.
- **Fruit** is where the city has the sign of an exported symbol (`marquee`), at the same distances. Like that sign it has no toggle, and deprecated code has none.
- Deprecated wins over everything else; blossoms (nested types) stay on a bare plant.
- Only plants with leaves are marked: classes, functions and interfaces, the same as in the city.
- A bare plant shows the pointer on its wood, because it has no leaves to light up.
- **Limit:** new growth colors the upper leaves. A plant with a single ball of leaves (an interface, a small tree) that is also in a complex folder looks yellow, not withered. The other plants of the folder still show it.

**Measured** with a real import of `packages/ui/src`, software rendering, near: 187 ms without indicators, 220 ms with all; one more draw call. Coverage and deprecation were filled in by hand, because that import has none.

**Checks:** type-check, lint, format, build; unit tests ui 2,410, parser 668, api 609 (39 live tests skipped; the live placement tests passed on a separate Neo4j), core 477, cli 65; 119 Chromium tests.

### File List

New in `packages/ui/src/features/canvas/`: `layouts/city/useIndicators.ts`; `skins/gardener/GardenerAtmosphere.tsx`, `fireflies.ts`, `plantHealth.test.ts`
Changed: `layouts/city/CityAtmosphere.tsx`, `components/atmosphere/SmogOverlay.tsx`, `smogUtils.ts`, `skins/index.ts`, `skins/skinConformance.test.tsx`, `skins/gardener/GardenerStructures.tsx`, `Plants.tsx`, `plantItems.ts`, `plantKinds.ts`, `treeGeometry.ts`

### Deployment

Only the UI changes. No settings, no data, no order.

---

## Dependencies
- 13-9, 13-10
