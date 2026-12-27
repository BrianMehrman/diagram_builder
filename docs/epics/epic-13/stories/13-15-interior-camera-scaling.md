# Story 13.15: Interior Camera Scaling

Status: review

## Story

**ID:** 13-15
**Key:** 13-15-interior-camera-scaling
**Title:** Interior Camera Scaling (Near-Plane and Movement Speed)
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-D: Continuous World
**Priority:** MEDIUM - Makes "walking into a room" feel right

**As a** user inside a structure,
**I want** camera movement speed and near-plane to scale down with proximity,
**So that** small interior spaces feel walkable instead of clip-through-able.

**Spec Reference:** `docs/specs/2026-07-07-one-world-two-skins-design.md` — Phase 4 / camera-side scale solution

---

## Acceptance Criteria

- **AC-1:** Pure function `interiorCameraParams(distanceToNearestStructure): { near, moveSpeed, zoomSpeed }` — logarithmic ramp from city defaults (current values) down to interior values (near plane small enough that method rooms never clip at touching distance); unit tested at city/threshold/interior distances
- **AC-2:** Camera controls consume the params reactively; transition is continuous (no snapping) as distance changes
- **AC-3:** No z-fighting or near-plane clipping artifacts inside a building on the medium fixture (manual verification checklist in the story + E2E camera-position assertions where possible)
- **AC-4:** City-scale navigation is unaffected when far from structures (params return exact current defaults beyond the outer threshold — regression-tested)
- **AC-5:** Works identically in both skins (conformance case: params are skin-independent)
- **AC-6:** All four CI checks pass

---

## Tasks/Subtasks

### Task 1: Params function (AC: 1, 4)
- [x] `interiorCameraParams` + tests (log ramp, exact defaults beyond threshold)

### Task 2: Controls integration (AC: 2, 3)
- [x] Wire into the camera controls layer (`useInteriorCamera`, mounted in `CameraController`; the distance comes from the structure envelopes, not from `nearestNodeId`, see the notes)
- [x] `camera.updateProjectionMatrix()` on near-plane changes, throttled

### Task 3: Verify (AC: 5, 6)
- [x] Conformance case; manual interior walkthrough; all four CI checks

---

## Dev Notes

- Cheap distance source: reuse the LOD controller's camera-distance computation rather than a new spatial query — it already runs per-frame-ish at the right cadence.
- Watch `exactOptionalPropertyTypes` when threading optional camera params (conditional spread pattern).

## Dependencies
- 13-14 (interiors exist to walk into)

## Dev Agent Record

### Completion Notes (2026-12-27)

**How it works.** `canvas/hooks/interiorCameraParams.ts` is the pure function and holds the constants; `Canvas3D` uses the same `DEFAULT_*` constants for the camera and both controls, so they cannot drift. `canvas/hooks/useInteriorCamera.ts` runs in the frame loop of `CameraController`: it reads the distance from the camera to the nearest structure envelope (`envelopesWithin` + `distanceToEnvelope`, 0 inside) ten times a second, and at once when the camera moved more than 2 since the last reading (an instant flight, Home). The three values follow their target in equal ratios per second (rate 15 when they shrink, 4 when they grow: a wall must not clip on arrival, but leaving may be gentle). It writes `camera.near` (and calls `updateProjectionMatrix()` only when near changed by 2 % or reached its target), `controls.zoomSpeed` (orbit) and `controls.movementSpeed` (fly) directly: no render, no store write. The active controls are read from refs each frame, so new controls after switching Orbit/Fly get the current values in the next frame; a new camera object likewise. With no envelopes (another layout, no codebase) the defaults are set at once. On unmount it hands back the defaults.

**Values and why.**

| | defaults (distance >= 25, or no city) | at the walls (distance 0) |
|---|---|---|
| near | 0.1 | 0.02 |
| fly speed | 50 | 3 |
| zoom speed | 1 | 0.5 |

- Ramp: `along = ln(1 + d/0.5) / ln(1 + 25/0.5)`, value = interior * (default/interior)^along. Logarithmic in the distance, equal ratios between: a halving of the distance changes all three by about the same factor. Continuous and monotonic (tested in steps of 1 cm); exactly the defaults from 25 on and for Infinity/NaN; negative distances count as 0.
- Threshold 25: ten building widths. The first choice (40) made the overview of the small fixture repositories (30 from the nearest structure) not exact; 25 keeps every Home view of a real repository at city scale and still starts early enough to slow the approach to a street.
- near 0.02: the near plane also cuts at the corners of the picture, about 1.6 times `near` away (3 cm here, 16 cm before). A room that is touched at 5 cm is clipped at 0.1 and whole at 0.02 (pictures). Smaller would cost depth precision (below), so this is not made smaller than needed.
- Fly speed 3: a building (2.5 wide) takes 0.8 s to cross instead of 0.05 s; at 10 away it is 21/s, at 25 away 50/s, so leaving is quick.
- Zoom speed: orbit's dolly already is a share of the distance to its **target** (0.95^zoomSpeed per notch), so it is right when the target is close. It is wrong only when the target is far and the camera is close to a structure (a notch then moves 5 % of that large distance, maybe through a building). Scaling it down helps exactly there, and hurts when the target is close (a room 1.3 away: 2.5 % instead of 5 % per notch, still usable). So it is only halved, not scaled like the others. The fly mode ignores it.

**Depth precision (AC-3).** With a 24-bit depth buffer a depth step at view depth z is about z^2 / (near * 2^24); `far` hardly matters while it is far larger than near, so a smaller far plane would not help, and it was not changed (far stays 10000). The ground is made of layers at y = 0.01 (district grounds, file plots, ground shadow), 0.015 (plot highlight), 0.02 (plot outlines): 0.005 apart. Seen at a grazing angle from height h the layers are 0.005 * z / h apart along the view, so they fight where `z^2/(near*2^24) > 0.005*z/h`, i.e. z > 0.005 * near * 2^24 / h:

| near | h = 1.5 (inside a class) | h = 3.6 (fixture class) | looking straight down from h |
|---|---|---|---|
| 0.1 (before) | 5600 | 2300 | h > 92 |
| 0.02 (inside) | 1100 | 470 | h > 41 |

Over the city from inside a building the layers therefore stay apart out to several hundred units (the city is smaller than that), and the near plane grows quickly with the distance to the walls (0.037 at 2 away, 0.061 at 10), so the only case that gets worse is hovering at the wall of a very tall structure (> 41 high) and looking straight down. The fixture's tallest class is 7 high. No logarithmic depth buffer, no other change.

**Other readers of `near` / the projection** (found by grep over `packages/ui/src`): none read `camera.near`. `NearbyLabels` reads `camera.projectionMatrix` each frame for its view test (it takes the changed matrix: a near plane of 0.02 instead of 0.1 changes nothing it can notice). `minimap/fovIndicator` uses position, target and a fixed 50-degree field. `SpatialOverview` has its own orthographic camera. `CameraControls.tsx` changes `camera.zoom` (its own `updateProjectionMatrix` keeps the current near). Raycasting (R3F events, `InstancedBatch.raycast`, sprites) uses `raycaster.near/far` (0/Infinity), not the camera's. drei `Html`, `Billboard`, `Grid` and `Text` do not read near. `useCameraTiltAssist` and `useLodCalculator` work on positions only. drei's `PerspectiveCamera` calls `updateProjectionMatrix()` in a layout effect on every render, which uses the current near, so a re-render (the store's camera position changes it often) does not put the default back; R3F only re-applies changed props, and the props `near`, `zoomSpeed`, `movementSpeed` are constants.

**AC-3 checklist** (medium fixture `tests/fixtures/repositories/medium-ts-repo`, flight to `UserService.authenticate`, 1280x720, Chromium with a software renderer (SwiftShader), **not a real graphics card**: depth precision and the look of fighting layers can differ there; before = the interior values set to the defaults, after = this story; each shot taken twice with the camera moved by 3 mm, the share of pixels that differ clearly is the flicker measure; pictures in the scratchpad as `s15-{before,after}-{architect,gardener}-*.png`, with `-b` for the moved camera):

| shot | clipping | layers fight (moved-camera difference before -> after) |
|---|---|---|
| in the class after the flight | none | architect 2.1 % -> 2.1 %, gardener 1.3 % -> 1.3 % |
| touching a room (5 cm in front of its face) | before: face cut away; after: whole face (architect) | architect 0.4 % -> 0.3 %, gardener 0.16 % -> 0.16 % |
| 15 cm in front of it | before: a wall cut at the corner (gardener); after: whole | architect 7.3 % -> 7.3 % (name text), gardener 2.2 % -> 0.1 % |
| 7 cm in front, angled | none | architect 6.3 % -> 4.8 %, gardener 0.3 % -> 0.1 % |
| at the side wall (4 cm) and in the corner (3 cm) | none | architect 6.7 % -> 6.3 % and 3.9 % -> 3.7 %, gardener 0.01 % -> 0.02 % and 0.3 % -> 0.3 % |
| out over the city from inside, and low out over it | none | architect 1.7 % -> 1.8 % and 0.28 % -> 0.27 %, gardener 0.18 % -> 0.18 % and 0 -> 0 |
| straight down from above the roof | none | architect 3.3 % -> 2.1 %, gardener 1.03 % -> 1.03 % |

The few percent that differ are edges and the text of labels moving by a pixel, equally before and after: no new fighting layers. Looked at the pictures: the out-over-the-city views are the same before and after (ground, paths, plots, far buildings steady).

**Tests.** `interiorCameraParams.test.ts` (city, threshold, just inside it, 0, negative, NaN, Infinity, monotonic and continuous in 1 cm steps, logarithmic); `useInteriorCamera.test.tsx` with the real R3F harness (defaults far away; interior values inside; orbit gets zoom speed, fly gets move speed; projection matrix of the new near; restored after leaving; no snap on a jump; follows in the frame after a jump at any phase of the reading interval; new controls get the values at once; no projection update while nothing changes and only in steps while it moves; a new camera object; no city; no store writes; unmount); a conformance case per skin in `skinConformance.test.tsx`; `tests/e2e/interior-camera.spec.ts` in both skins (far: near exactly 0.1, far 10000, fov 75; after a flight to a method near <= 0.03; fly, `w` held 0.3 s: 1.3 (architect) / 0.8 (gardener) units inside the building, 13.1 / 14.1 over the city; Home: exactly 0.1 again).

**Deliberate breakages** (one at a time, each made unit tests fail, then restored): no NaN guard; fly speed not scaled; no outer threshold; no `updateProjectionMatrix()`; projection update every frame; no smoothing of near; no re-read after a jump; fly speed not applied to the controls; no reset for an empty city; and the hook removed from `Canvas3D` (the E2E failed with near 0.1 instead of <= 0.03 in both skins). One of them (no re-read after a jump) first passed, because the test clock ran in the wrong unit; the clock was fixed and a test added.

**Deviations from the story.** (1) The Dev Notes suggest the LOD controller's camera distance and `nearestNodeId`; that is the distance to node **centers** (a building is 2.5 wide, so at the wall it is still 1.25 away, and inside a class it is never 0), so the distance to the structure envelopes is used instead: it is 0 inside, exact at the wall, cheap (grid index) and the same for both skins. (2) The story speaks of "controls consume the params reactively"; no React reactivity is used, on purpose (no render per frame): the frame loop writes to the camera and controls objects. (3) No change to far, no log depth buffer.

**Existing tests changed:** none except an added case in `skinConformance.test.tsx` (new import and one `it` per skin).

**Not verified / limits.** Real graphics card (see above); the depth-bit count of the software renderer was not read back. A tall structure (> 41) with the camera hovering at its wall looking straight down can show fighting ground layers (calculated above, not seen). Zoom speed was not tried by hand with a wheel; it follows from the dolly formula of three's OrbitControls.

### File List

- `packages/ui/src/features/canvas/hooks/interiorCameraParams.ts` (+ `.test.ts`): the pure function and the constants
- `packages/ui/src/features/canvas/hooks/useInteriorCamera.ts` (+ `.test.tsx`): the frame-loop hook
- `packages/ui/src/features/canvas/Canvas3D.tsx`: uses the constants, refs on both controls, mounts the hook
- `packages/ui/src/features/canvas/skins/skinConformance.test.tsx`: conformance case
- `tests/e2e/interior-camera.spec.ts`: E2E in both skins
- `docs/epics/epic-13/stories/13-15-interior-camera-scaling.md`, `docs/sprints/sprint-status.yaml`, `docs/architecture.md`, `README.md`
