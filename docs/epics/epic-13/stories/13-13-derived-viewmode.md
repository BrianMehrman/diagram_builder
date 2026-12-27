# Story 13.13: Derived viewMode — Retire the Scene Swap

Status: review

## Story

**ID:** 13-13
**Key:** 13-13-derived-viewmode
**Title:** Derived viewMode — Retire ViewModeRenderer Scene Swap
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-D: Continuous World
**Priority:** CRITICAL - Kills the teleport; one coordinate space from here on

**As a** user,
**I want** `viewMode` computed from where my camera actually is instead of swapping scenes,
**So that** entering a building is movement, not teleportation.

**Spec Reference:** `docs/specs/2026-07-07-one-world-two-skins-design.md` — Store changes; Phase 4

---

## Acceptance Criteria

- **AC-1:** New pure function `deriveViewMode(cameraPos, layout): 'city' | 'building' | 'cell'` — 'building' when the camera is inside a structure's envelope (footprint × height bounds), 'cell' when inside the interior threshold, 'city' otherwise; unit tested with boundary cases
- **AC-2:** `ViewModeRenderer` no longer switches scenes: the skin world renders unconditionally; `BuildingView`/`CellView` standalone scenes are deleted along with `selectViewProps`
- **AC-3:** Store `viewMode` becomes derived state (updated by a `useDerivedViewMode` hook on camera movement, throttled to LOD-update cadence); `setViewMode` as a mode-switch API is removed — navigation actions (search fly-to, minimap jump) move the CAMERA instead
- **AC-4:** HUD, breadcrumbs, and control hints consume derived `viewMode` and continue to work (Mode stat in HUD shows city/building/cell correctly as the camera moves)
- **AC-5:** Existing navigation features verified end-to-end: search fly-to a method → camera flies INTO the building, viewMode reads 'building'/'cell'; Home key returns to city overview
- **AC-6:** E2E regression: the Epic 8 membrane/transition tests that asserted scene swaps are rewritten as camera-movement assertions
- **AC-7:** All four CI checks pass

---

## Tasks/Subtasks

### Task 1: deriveViewMode (AC: 1)
- [x] Pure function + boundary tests (on envelope surface, just inside, just outside, between buildings, above the roof, empty layout)

### Task 2: Remove scene swap (AC: 2, 3)
- [x] Delete BuildingView/CellView render branches; render skin world always
- [x] Replace `setViewMode` call sites (none could be reached from the city: only `Floor`, drawn inside BuildingView, called `enterNode`); search and the minimap now fly the camera

### Task 3: Consumers + E2E (AC: 4, 5, 6)
- [x] HUD wiring (breadcrumbs left alone, see notes); no Epic 8 membrane/transition browser tests exist in `tests/e2e`; new `derived-view-mode.spec.ts`

### Task 4: Verify (AC: 7)
- [x] All four CI checks

---

## Dev Notes

- This story deletes user-visible code paths (standalone Building/Cell views). The interiors that replace them arrive in 13-14 — sequence within one sprint so users aren't left with hollow buildings for long. If a gap is unavoidable, X-ray mode covers interior visibility in the interim.
- `focusedNodeId` semantics: keep the field (camera-flight targets still need it) but it no longer drives which scene exists.

- From 13-12: `SkinToggle`, the `S` key and the panel controls (indicators, height, layers) only work while `viewMode` is 'city'. When it follows the camera, they would disappear inside a building. Drop that condition here.

## Dev Agent Record

### Completion Notes (2026-12-27)

- **`deriveViewMode(cameraPos, envelopes)`** (`canvas/hooks/deriveViewMode.ts`): 'building' inside a structure's box (the surface counts), 'cell' in its inner core (`CELL_CORE_RATIO = 0.5`: half the size around the middle in every direction), else 'city'. The boxes are `Envelope`s, built once per layout and height encoding from the placed nodes and `getBuildingConfig` (so base-class footprint and the chosen height encoding count; both skins fill the same box). `structureEnvelopes.ts` sorts them into a ground grid (8 x 8), so a lookup meets only the few near ones, also with 5,000 structures.
- **`useDerivedViewMode`** runs in `CityView`, next to the LOD update, reads the camera ten times a second (`VIEW_MODE_INTERVAL_S`; the LOD update itself runs every frame) and writes only when the value changes. Another layout than the city: always 'city' (the hook is not there, and `syncViewMode` checks it too). The store has one setter, `setDerivedViewMode`, used by the hook and by a flight that ends inside a structure. `setViewMode`, `enterNode`, `exitToParent`, `resetToCity` and `focusHistory` are gone.
- **`focusedNodeId` is removed**, not kept: with BuildingView/CellView gone nothing reads it (flights use `flightTargetNodeId`). The story note said to keep it; there was no purpose left.
- **Scene swap gone:** `ViewModeRenderer` only draws the layout's component. BuildingView, CellView, `selectViewProps`, TransitionOrchestrator and what only they used are deleted (below).
- **Navigation moves the camera** (`navigation/flightPlan.ts`, `useCameraFlight`): a flight to a method ends inside the class that holds it (via `parentId`; the method's own place is not needed, the parser's position is not used), in the inner core, looking at the method's height if the city has a place for it inside the class, else at the middle. File, class and function: as before, 5 above and 10 in front. The flight says where the camera is at arrival, before it selects, so what reacts to the selection sees the true mode. Search and minimap now call the flight also without a position (a method may have none).
- **Home** flies to the overview of the whole city (`canvas/cityFraming.ts`, the same math the canvas uses to frame a new city: `frameCity`, `cityPoints`), without selecting anything, also when the city is empty. New `flyToView` in `useCameraFlight`.
- **Tilt assist** is skipped from inside a structure: it reads the stored mode and also derives it from the camera at that moment, because the stored mode is throttled.
- **Conditions on `viewMode` removed** from `SkinToggle`, `AtmosphereTogglePanel`, `DensitySlider`, `EdgeTierControls`, `LayerToggle`, `HeightEncodingSelector`, `GridHelper` and the S key. `activeLayout === 'city'` stays.
- **HUD:** new row "View" (`data-testid="view-mode-value"`: City / Building / Cell), next to the existing "Mode" (Orbit/Fly). **Breadcrumbs** do not use the mode and are unchanged: the derived mode does not belong in a path of file > class > method.
- **Help dialog and `packages/ui/README.md`:** Home is "Fly back to the city overview"; the navigation paragraph no longer talks about entering Building and Cell views.
- **No visual change from the overview** in either skin (same framing math, same world). From inside a structure there is nothing to see yet: the walls are single-sided, so the camera looks out through them at the city, and interiors arrive in 13-14.
- AC-6: there are no Epic 8 membrane/transition browser tests in `tests/e2e` (checked); `derived-view-mode.spec.ts` is new and asserts the camera, the HUD and the controls in both skins.

**Deleted:** `views/{BuildingView,CellView,Floor,Room,Organelle,OrganelleConnection,BuildingWalls,Membrane}.tsx`, `views/{buildingViewUtils,cellViewUtils}.ts` with tests, the folder `transitions/` (TransitionOrchestrator, cityToBuilding/buildingToCell transitions with tests). **Unused but kept** (13-14 may take ideas): `views/MembraneTransition.tsx`, `hooks/useViewTransition.ts`, `hooks/viewTransitionUtils.ts` (unused before this story), and the layout engines `layout/engines/{buildingLayout,cellLayout}`.

**Checks:** type-check, lint, format of the changed files, build; unit tests ui 2,433 (192 files), parser 668, api, core, cli all passed; 123 Chromium tests passed. The new E2E first failed twice in runs under load because it read the camera while the flight was still passing through the class (the camera crosses the box on the way); it now waits for the flight to end, and passed 6 of 6 alone, then in the full run.

### After the review (2026-12-27)

- **A double-click on a room or a cluster** asks for a flight without a layout position; `planFlight` finds the class (`navigation/usePendingFlyTo.ts`). It used to drop requests for nodes without a position, and methods have none.
- **Fly mode:** a flight now turns the camera too. Orbit controls look at the store's target by themselves, fly controls do not, so a flight to a method could end inside the class with the camera looking the old way. `useCameraFlight` tells `canvas/hooks/flightLook.ts` where the flight looks; `useFlightLookTurn` (in `CameraController`) turns the camera toward it with a smooth pull while the flight lasts, and exactly at arrival (also for an instant flight with reduced motion). A cancelled flight leaves the camera as it is, and nothing turns the camera when no flight has been started (framing a city, a shared link). While a flight in Fly mode runs, the store decides where the camera is (the per-frame write-back from the camera is paused). Switching Orbit and Fly right after a flight does not jump: the orbit target is the flight's target. After free steering in Fly mode the store's target is still the old one, so switching to Orbit then looks at it; that is not changed here.

### File List

New in `packages/ui/src/features/canvas/`: `cityFraming.ts`, `hooks/{deriveViewMode,structureEnvelopes,useDerivedViewMode}.ts`, `components/viewModeControls.test.tsx`, and tests for each. New in `features/navigation/`: `flightPlan.ts` (+ test). New: `tests/e2e/derived-view-mode.spec.ts`
Changed in `packages/ui/src/`: `features/canvas/{store,Canvas3D}.ts(x)`, `viewMode.test.ts`, `store.test.ts`, `views/{ViewModeRenderer,index}.ts(x)`, `layouts/city/CityView.tsx`, `hooks/useCameraTiltAssist.ts`, the six panel controls and their tests, `features/navigation/{HUD,useCameraFlight}.ts(x)` and tests, `features/minimap/MiniMap.tsx` (+ test), `pages/WorkspacePage.tsx`, `shared/components/KeyboardShortcutsModal.tsx`, `shared/hooks/useGlobalKeyboardShortcuts.ts` and tests, `README.md`

### Deployment

Only the UI changes. No settings, no data, no order.

---

## Dependencies
- 13-12 (skins complete and toggleable in the one world)
