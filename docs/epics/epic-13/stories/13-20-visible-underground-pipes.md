# Story 13.20: Underground Pipes That Can Be Seen

Status: review

## Story

**ID:** 13-20
**Key:** 13-20-visible-underground-pipes
**Title:** Underground Pipes That Can Be Seen
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Between Epic 13-B and 13-C
**Priority:** HIGH - The roots of the Gardener skin use the same depth and ground

**As a** user,
**I want** to see the pipes when I turn the underground on,
**So that** I can tell which files import which.

**Spec Reference:** `docs/specs/2026-12-26-deterministic-layout-plan.md` — "Not in this phase", C

---

## Acceptance Criteria

- **AC-1:** In a browser test with two connected files, seen from the first camera position, the pipe has a contrast of at least 3:1 to the ground
- **AC-2:** Imports and inheritance can be told apart by color and by thickness
- **AC-3:** With U off the picture is the same as before turning it on
- **AC-4:** In a real import of `packages/ui/src`, seen as a whole, pipes are visible, and the drawing cost with U on is measured and in the story
- **AC-5:** Buildings still hide the pipes behind them
- **AC-6:** All four CI checks and the Chromium tests pass

---

## Tasks/Subtasks

### Task 1: Measure (AC: 4)
- [x] Pictures and draw calls of a real import with U on, before the change

### Task 2: Pipes and ground (AC: 1, 2, 3, 5)
- [x] Nothing on the ground covers the pipes; colors and thickness that show from far away

### Task 3: Verify (AC: 1, 3, 4, 6)
- [x] Browser test for contrast, proven to fail on the old code; all checks

---

## Dev Notes

- Code: `views/pipeUtils.ts`, `components/UndergroundPipe.tsx`, `components/CityUnderground.tsx`, `views/GroundPlane.tsx`.
- 13-10 reuses `calculatePipeRoute` and `getPipeDepth`: leave them as they are.

## Dev Agent Record

### Completion Notes (2026-12-26)

**Why they were invisible:** turning the underground on laid a dark layer over the ground "to make it see-through". The ground is only a grid and tinted areas, so that layer hid the pipes and nothing else. The pipes were also dark, and thinner than one pixel when the whole city is in view.

**What changed**
- The dark layer is gone. The grid fades instead.
- Pipes are drawn before everything transparent on the ground, so the ground tints them. Buildings still hide them.
- Imports are blue, inheritance is orange and wider, `implements` is violet (drawn since 13-18). Widths are in screen pixels, so a pipe shows from any distance.
- All pipes of one type are one object. Only the corners of a pipe are rounded; the old curve made a loop beyond its ends.

**Measured** with a real import of `packages/ui/src`, about 530 pipes, the whole city in view, software rendering:

| | Draw calls | Median time per frame |
| --- | --- | --- |
| U off | 349 | about 136 ms |
| U on, before (pipes not visible) | 1,934 | 294 ms |
| U on, now | 353 | 235 ms |

Not measured with a graphics card.

**Checks:** type-check, lint, format, build; unit tests ui 2,325 of 2,326, parser 664, api 603, core 477, cli 65; 113 Chromium tests. The new browser test compares pictures with U off and on, and finds no visible pipe at all with the old code. The one unit failure was `placementMemory.test.ts` (limit one second): it took 1.1 s while four suites ran at the same time, and about 60 ms alone, 3 of 3. Not related to this story.

**Limits**
- With all pipes of a large repository on, single connections are hard to follow. Selecting a file shows only its own.
- Pipes inside one folder were still drawn in real imports; 13-18 fixed that.

### File List

New: `tests/e2e/underground-contrast.spec.ts`
Renamed: `components/UndergroundPipe.tsx` to `UndergroundPipes.tsx`, with its test
Changed: `CityUnderground.tsx`, `views/pipeUtils.ts`, `views/GroundPlane.tsx`, `skins/skinConformance.test.tsx` (counts wide lines), `cityViewMocks.tsx`, `CityView*.test.tsx`, `OverheadWire.test.ts`, `tests/e2e/underground-key.spec.ts`

### Deployment

Only the UI changes. No settings, no data, no order.

---

## Dependencies
- None. Before 13-18 and 13-10
