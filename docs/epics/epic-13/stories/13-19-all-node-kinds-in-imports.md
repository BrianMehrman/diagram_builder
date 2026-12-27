# Story 13.19: Every Kind of Node in Real Imports

Status: review

## Story

**ID:** 13-19
**Key:** 13-19-all-node-kinds-in-imports
**Title:** Every Kind of Node in Real Imports
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-B: Deterministic Semantic Layout
**Priority:** HIGH - The city can draw these kinds, but no real import contains them

**As a** user,
**I want** interfaces, enums, variables and external libraries to appear when I import a repository,
**So that** the city shows the whole codebase and what it depends on.

**Spec Reference:** `docs/specs/2026-07-07-one-world-two-skins-design.md` — table of node kinds; `docs/specs/2026-12-26-deterministic-layout-plan.md` — "Not in this phase", B

**Decided on 2026-12-26 by the owner:** in scope for this epic. Goes after 13-8 and before 13-9, and is released together with Phase B, because it makes plots larger and so rearranges the city.

---

## Acceptance Criteria

- **AC-1:** Importing a fixture with an exported interface, enum and constant gives one node of each kind, on the plot of its file
- **AC-2:** `import React from 'react'` gives one external library node, however many files import it, with an `imports` edge from each of them. It stands outside the last ring
- **AC-3:** A class that implements an imported interface has an `implements` edge to it. (Drawing it is story 13-18: `useCityFiltering` leaves these edges out)
- **AC-4:** Only top-level variables become nodes; local variables inside functions do not. A constant that holds a function stays a function, as today
- **AC-5:** Adding a second library does not move the first
- **AC-6:** Existing imports still open, without the new kinds
- **AC-7:** The number of nodes and the import time of this repository's packages, before and after, are in the story
- **AC-8:** All four CI checks and the Chromium tests pass, one of them with a real import

---

## Tasks/Subtasks

### Task 1: Parser (AC: 1, 3, 4)
- [x] Extract interfaces, enums and top-level variables; add `enum` and `variable` to `DependencyNodeType`
- [x] Add nodes and `exports` edges in `graph-builder.ts`, so that 13-17 finds their file as parent
- [x] Resolve `implements` to the interface node

### Task 2: External libraries (AC: 2)
- [x] Call `detectExternalImports` and `infrastructureClassifier` in the import; one node per package
- [x] Check storage and reading back (`graph-storage.ts`), and all tiers

### Task 3: Layout (AC: 2, 5)
- [x] External nodes have type `module`, which `useCityFiltering` and `useCityLayout` take for folders: tell them apart
- [x] Keep libraries in place (`externalZones.ts` divides the circle by their number today)
- [x] Raise `PLACEMENT_VERSION` from 13-8

### Task 4: Verify (AC: 6, 7, 8)
- [x] Browser test with a real import; measurements; all checks

---

## Dev Notes

- Found while planning Phase B: `detectExternalImports` has tests but no caller, and `graph-builder.ts` makes only files, classes, functions and methods.
- The exporters and the File tier also read these kinds; check their output.
- The API runs the built parser: build `packages/parser` before importing. New kinds appear after a new import only.

## Dev Agent Record

### Completion Notes (2026-12-26)

**What an import contains now:** interfaces, enums and top-level variables, each on the plot of its file, and one node per external library outside the last ring. A class that implements an imported interface has an edge to it.

**Decisions**
- **`variable` is in the Symbol tier** (it was in Detail). The city draws only the Symbol tier, so variables would never have appeared.
- **What counts as a library:** a package name in an import. Not libraries: relative paths, the repository's own packages, and aliases like `@/`, `~`, `#`, `$lib` and `virtual:`. Versions come from `package.json`.
- **Libraries keep their place.** They are part of the stored placement. A new one takes the nearest free spot in its group. When the city grows up to them, all move out by the same distance.
- **Small buildings are drawn in batches** (`SmallBuildings.tsx`), like the function kiosks. Drawn one by one, they made the city about 7 times slower. Interfaces with methods keep a building of their own.
- **Their name is drawn once:** on the sign if it is visible, otherwise on a label. Functions still show both, as before.

**Measured** (real imports into an empty Neo4j; "after" ran while other checks used the machine, so its parse times are on the high side):

| Package | Nodes / edges before | After | Parse, s | Store, s |
| --- | --- | --- | --- | --- |
| core | 276 / 1,102 | 391 / 1,247 | 4.1 → 5.8 | 4.6 → 3.4 |
| api | 404 / 2,013 | 665 / 2,462 | 6.1 → 9.7 | 3.5 → 2.9 |
| parser | 335 / 1,664 | 523 / 2,125 | 4.4 → 4.9 | 2.1 → 1.7 |
| ui | 1,182 / 4,517 | 1,998 / 5,912 | 15.4 → 15.8 | 5.2 → 5.7 |

No node without a parent, no overlaps. The city gets wider: `ui` from radius 209 to 258, `api` from 160 to 183.

Drawing the whole `ui` city, software rendering, median time per frame: 55 to 65 ms with the old kinds only, 441 ms with the new kinds one by one, 133 ms in batches. Not measured with a graphics card. The browser test for draw calls now has 2,403 nodes and the same limits.

**Checks:** type-check, lint, build; unit tests ui 2,322, parser 664, api 603, core 477, cli 65; live tests with a throwaway Neo4j; 111 Chromium tests. The new browser test imports a real folder twice, and fails when libraries forget their place. `placementMemory.test.ts` (5,000 files in under a second) failed once while eight jobs ran at the same time, and passed 3 of 3 alone.

**Limits**
- `require()` and `export … from 'library'` make no library node.
- An alias from `tsconfig.json` such as `@components/x` can look like a library.
- Type aliases (`type X = …`) are not nodes.
- A library's version is `unknown` when only `packages/x/src` is imported, because its `package.json` lies outside.
- X-ray shows no contents for the new kinds. `implements` edges are not drawn (13-18).

### File List

New: `packages/parser/src/analysis/declaration-extractor.ts`, `packages/parser/src/graph/type-resolver.ts`, `packages/parser/src/repository/package-info.ts`, `packages/ui/src/features/canvas/components/buildings/SmallBuildings.tsx`, `smallBuildingUtils.ts`, `packages/ui/src/features/canvas/layouts/city/moduleGroups.ts`, their tests, `packages/parser/src/graph/node-kinds.test.ts`, `externalZones.test.ts`, `tests/e2e/node-kinds.spec.ts`

Changed: `analyzer.ts`, `declaration-flags.ts`, `import-export-extractor.ts`, `externalDetector.ts`, `call-resolver.ts`, `dependency-graph.ts`, `graph-builder.ts`, `inheritance-extractor.ts`, `pipeline.ts` (parser); `semantic-tier.ts` (core); `graph-storage.ts`, `graph-service.ts`, `init-db.ts`, `placement-schema.ts` (API); `externalZones.ts`, `radialCityLayout.ts`, `placementMemory.ts`, `placementSync.ts`, `useCityLayout.ts`, `useCityFiltering.ts`, `CityView.tsx`, `CityDistricts.tsx`, `functionShopGroups.ts`, `ExternalBuilding.tsx`, `infrastructure/*.tsx`, `FileTreeView.tsx` (UI); `city-performance.spec.ts`, `stable-city.spec.ts` (browser tests)

### Deployment

- Build core and parser before the API, as the Docker build does. Restart the API: it creates constraints for `Enum`, `Variable` and `Module` at start. Deploy API and UI together: the API refuses placements without libraries. No new settings.
- Existing imports open unchanged, without the new kinds. They appear after a new import.
- Every city is arranged anew once, because `PLACEMENT_VERSION` is now 2.

---

## Dependencies
- 13-17 (parents by `exports` edges), 13-8 (stored placement)
