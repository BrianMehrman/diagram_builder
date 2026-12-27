# Story 13.16: Regression Suite for the v2 City

Status: ready-for-dev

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
- [ ] Remove `setCityVersion('v1')`; 10 of the 33 tests fail without it. Rewrite those against v2
- [ ] Give the `useCityLayout` mock real `districts` with blocks and children: it returns `[]`, so v2 has nothing to draw
- [ ] Mock `OverheadWire`, `UndergroundPipe`, `FilePlots`, `FunctionShops` and `NearbyLabels` as test ids

### Task 2: Cover the untested parts (AC: 2, 4)
- [ ] Overhead wires, underground pipes, ground opacity, x-ray, signs and labels, above-ground gate
- [ ] Replace or delete the tests that cannot fail

### Task 3: Prove it (AC: 3, 5)
- [ ] Make each change listed in AC-3 in turn, note the failing test, and undo it
- [ ] Run all four CI checks

---

## Dev Notes

- Keep `vi.mock` paths on the component modules, not on `CityView`'s imports. 13-4 routes the same modules through the skin registry, and the suite must pass there without assertion changes.
- 13-3 deletes `setCityVersion`; after this story the suite no longer uses it.

## Dependencies
- 13-1. Blocks 13-3 and 13-4 (13-2 adds unused code only, but run this first to keep one order)
