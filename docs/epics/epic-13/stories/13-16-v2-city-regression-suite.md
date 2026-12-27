# Story 13.16: Regression Suite for the v2 City

Status: review

> **Order: directly after 13-1, before 13-2.** Filed by Story 13-1, which found that the Epic 10-1
> suite tests only the v1 city. The number is the next free one, not the position.

## Story

**ID:** 13-16
**Key:** 13-16-v2-city-regression-suite
**Title:** Regression Suite for the v2 City
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-A: Skin Seam (prerequisite)
**Priority:** CRITICAL - without it, 13-3 and 13-4 can lose parts of the city with every test green

**As a** developer refactoring the city behind the skin seam,
**I want** tests that render the v2 city and notice when a part of it goes missing,
**So that** "zero visual change" in 13-3 and 13-4 is checked and not assumed.

**Plan Reference:** `docs/specs/2026-07-07-one-world-two-skins-plan.md` - Findings from Story 13-1

---

## Acceptance Criteria

- **AC-1:** `CityView.test.tsx` runs with the default `cityVersion` (`v2`). The `setCityVersion('v1')` line in `beforeEach` is gone.
- **AC-2:** With v2, tests cover: file plots and class, function and interface buildings; overhead wires (calls) and the cross-district toggle; underground pipes with the layer on and off, and for a selected node; ground opacity following the underground toggle; x-ray buildings; signs and labels by level of detail; external buildings; the above-ground gate over buildings, wires and atmosphere.
- **AC-3:** Each of these changes makes at least one test fail: not rendering `CityDistricts`; not rendering `OverheadWire`; not rendering `CityUnderground`; a constant ground opacity; ignoring x-ray in `CityDistricts`; moving `CityAtmosphere` out of the above-ground gate. The results are written in the completion notes.
- **AC-4:** Tests that cannot fail are replaced or deleted: those that only set a store value and read it back, and `expect(queryBy...).toBeDefined()`, which also passes for `null`.
- **AC-5:** No production code changes. All four CI checks pass.

---

## Tasks/Subtasks

### Task 1: Move the suite to v2 (AC: 1, 2)
- [x] Remove `setCityVersion('v1')`; 10 of the 33 tests fail without it. Rewrite those against v2
- [x] Give the `useCityLayout` mock real `districts` with blocks and children: it returns `[]`, so v2 has nothing to draw
- [x] Mock `OverheadWire`, `UndergroundPipe`, `FilePlots`, `FunctionShops` and `NearbyLabels` as test ids

### Task 2: Cover the untested parts (AC: 2, 4)
- [x] Overhead wires, underground pipes, ground opacity, x-ray, signs and labels, above-ground gate
- [x] Replace or delete the tests that cannot fail

### Task 3: Prove it (AC: 3, 5)
- [x] Make each change listed in AC-3 in turn, note the failing test, and undo it
- [x] Run all four CI checks

---

## Dev Notes

- Keep `vi.mock` paths on the component modules, not on `CityView`'s imports. 13-4 routes the same modules through the skin registry, and the suite must pass there without assertion changes.
- 13-3 deletes `setCityVersion`; after this story the suite no longer uses it.

## Dependencies
- 13-1. Blocks 13-3 and 13-4 (13-2 adds unused code only, but run this first to keep one order)

---

## Completion Notes (2026-12-26)

The city suite now runs on the default city (v2) and `setCityVersion` is not used anywhere in it. The old 853-line file is split into three test files plus two helpers, all in `packages/ui/src/features/canvas/layouts/city/`. No production file changed.

**Fixtures.** `cityViewTestUtils.ts` holds two districts with one file each, with classes, an abstract class, an interface, functions, an external library, `calls`, `imports` and `extends` edges, and a parse result that is put in the store. The `useCityLayout` mock returns real districts, blocks and children. `cityViewMocks.tsx` has the stand-ins for leaf components. Each suite mocks them by the leaf's own module path (for example `components/FilePlots`, `components/OverheadWire`, `components/UndergroundPipe`), never through CityView's imports, so 13-4 should not need assertion changes. `vi.mock` is hoisted, so each test file repeats the list of `vi.mock` lines.

**AC-3: each breakage, the suite run, the tests that failed (all seen, then undone)**

| Breakage in production code | Tests failing (of 42) | Examples |
|---|---|---|
| `CityBlocks`: `CityDistricts` not rendered | 11 | `draws one land plot per file block`; `draws class, interface and abstract class buildings on the plots`; `draws functions as shops, in one batch` |
| `CitySky`: `OverheadWire` not rendered | 5 | `draws a wire for a call between districts when the camera is close, at LOD 4`; `draws the wire of the selected node from LOD 2, whatever the camera distance` |
| `CityView`: `CityUnderground` not rendered | 7 | `draws pipes for imports and inheritance between districts when the layer is on`; `shows only the pipes of a selected node even with the layer off` |
| `CityView`: constant ground opacity (`1`) | 1 | `fades when the underground layer is turned on, and returns when it is off` |
| `CityDistricts`: x-ray ignored (camera always `null`) | 3 | `draws x-ray buildings for classes and functions, and the plots stay`; `goes back to the normal buildings when x-ray is turned off`; `draws only the plot labels in x-ray mode` |
| `CityView`: `CityAtmosphere` moved out of the above-ground gate | 1 | `draws none of them when the layer is off` |

A second, separate run of the same six breakages gave the same result (2 failures instead of 3 for x-ray, which was broken in a slightly different way). Six more also fail the suite: the atmosphere, all wires, the function shops or the labels removed, edges inside a district drawn, and the inheritance toggle ignored.

Not covered: the crane, coverage and deprecated indicators, and signs that appear only from LOD 3.

After each run the file was restored; `git status` shows no production file changed.

**Tests deleted (AC-4).** All 33 old tests were replaced. These could not fail, so none was kept:
- Hover (3), selection (3) and drill-down (4) tests: they set a store value and read it back and never looked at the city. The store has its own tests.
- `renders without crashing` and `ClusterBuilding` tests (3): `expect(...).toBeDefined()` also passes for `null`, and clustering is disabled in `CityBlocks`.
- v1 tests: `CityEdge` for each visible edge, edges without positions, `contains` edges, and the v1 camera and x-ray paths. v1 is being deleted in 13-3.
- `renders ground plane` / `LodController` used `toBeDefined()` on `getByTestId`; replaced by `not.toBeNull()`.

**Test counts.** City suite: 33 tests before, 42 now (`CityView.test.tsx` 10, `CityView.buildings.test.tsx` 14, `CityView.edges.test.tsx` 18). Full UI suite: 2,192 before, 2,201 now, all passing (175 files).

**Left out on purpose.** `implements` edges are not tested: they are never drawn (known bug in `useCityFiltering`, not fixed here). The CityEdge tests are gone with v1.

**File list**
- `packages/ui/src/features/canvas/layouts/city/CityView.test.tsx` (rewritten: shell, ground opacity, camera, above-ground gate)
- `packages/ui/src/features/canvas/layouts/city/CityView.buildings.test.tsx` (new)
- `packages/ui/src/features/canvas/layouts/city/CityView.edges.test.tsx` (new)
- `packages/ui/src/features/canvas/layouts/city/cityViewTestUtils.ts` (new)
- `packages/ui/src/features/canvas/layouts/city/cityViewMocks.tsx` (new)
- `docs/epics/epic-13/stories/13-16-v2-city-regression-suite.md`
