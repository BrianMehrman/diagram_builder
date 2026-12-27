# Story 13.12: Skin Toggle UI with Camera and Selection Preservation

Status: review

## Story

**ID:** 13-12
**Key:** 13-12-skin-toggle-ui
**Title:** Skin Toggle UI with Camera and Selection Preservation
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-C: Gardener Skin
**Priority:** HIGH - The signature feature ships here

**As a** user,
**I want** an Architect ⇄ Gardener toggle that swaps the visual language without moving anything,
**So that** my spatial memory, selection, and camera survive the swap.

**Spec Reference:** `docs/specs/2026-07-07-one-world-two-skins-design.md` — Concept; Testing strategy

---

## Acceptance Criteria

- **AC-1:** Toggle control in the canvas toolbar (pattern-matched to the height-encoding selector from 10-23): 🏙 Architect / 🌳 Gardener, keyboard shortcut `S`, ARIA-labeled (WCAG AA per Epic 7-8 standards)
- **AC-2:** Toggling preserves exactly: camera position/target, selected node, focused node, active LOD level, all layer/atmosphere toggles, URL state (skin joins the URL-sync params from the canvas-url-sync work)
- **AC-3:** Node world positions are identical in both skins — asserted by a conformance test comparing rendered position maps
- **AC-4:** Behavioral conformance cases added to the 13-5 harness and passing for BOTH skins: selection works, search fly-to works, LOD transitions at same camera distances, toggle round-trip is lossless
- **AC-5:** E2E: toggle via `data-testid="active-skin"`, assert camera + selection unchanged via `window.__canvasStore`
- **AC-6:** Skin choice persists across sessions (URL param takes precedence; localStorage fallback)
- **AC-7:** All four CI checks pass

---

## Tasks/Subtasks

### Task 1: Toggle UI (AC: 1)
- [x] Toolbar control + `S` shortcut (register alongside Epic 7-4 global shortcuts) + ARIA

### Task 2: Preservation guarantees (AC: 2, 6)
- [x] Audit that no skin component writes camera/selection on mount (mount effects are the likely leak)
- [x] Add `skin` to URL sync (respect the "skip replaceState when URL unchanged" fix) + localStorage fallback

### Task 3: Conformance behavioral cases (AC: 3, 4)
- [x] Position-map equality across skins; selection/fly-to/LOD cases parameterized over both skins

### Task 4: E2E + verify (AC: 5, 7)
- [x] Playwright toggle test; all four CI checks

---

## Dev Notes

- Gate: 13-9/13-10/13-11 aliases must all be gone — shipping a toggle where half the gardener is secretly city components undermines the whole feature.
- Zustand: keep the store `activeSkin` selector primitive (string), never select the skin object.

- The keys C, X and U do nothing while a side panel is open (`useGlobalKeyboardShortcuts.ts`). Decide whether the skin key follows that rule.

- From 13-11: the indicator toggles describe the city ("Cranes", "Smog", "Striped overlay"). In the garden they mean new growth, withered leaves and bare plants, so their texts should follow the skin.

## Dev Agent Record

### Completion Notes (2026-12-27)

- **Buttons in the top bar**, not in the tools panel next to the height selector: this is the main feature, and it is visible without opening a panel. They are only there when a codebase is shown as a city, not in the debug layout.
- **`S`** does the same, but not in fly mode, where it moves back. Like C, X and U it does nothing while a side panel is open. The keyboard help now lists S, X and U.
- **Address and memory:** `skin` is always in the address. A skin in the address wins; otherwise the last choice from the browser is used. Opening a link with a skin shows it but does not change what is remembered. Links copied with Ctrl+Shift+S have it too; shared viewpoints (`?viewpoint=`) do not.
- **Audit (Task 2):** no skin component writes the camera or the selection when it appears. One thing did stay behind: a building removed under the pointer stayed "hovered". `CityView` clears that when the skin changes.
- **Panel texts follow the skin** (`SceneSkin.texts`): names of the indicators, "Plant Height", the legend of the vines with their colors.
- **Conformance suite, both skins:** a click at the place of a node selects that node, for each kind except files; a double click asks to fly there; the same level of detail at the same distance; the same state and picture after switching and back. Verified that moving the plants by 3 or not clearing the hover makes it fail.
- That click test compares places as a person meets them, instead of a map of positions (AC-3): plants are drawn in batches, so there is no one object per node.

**Checks:** type-check, lint, format, build; unit tests ui 2,451, parser 668, api 609 (39 live tests skipped), core 477, cli 65; 121 Chromium tests, of which one ("keep files in place after a new import") ran out of time in the full run on a busy machine and passed alone, 3 of 3.

### File List

New in `packages/ui/src/features/canvas/`: `components/SkinToggle.tsx`, `skins/skinPreference.ts`. New: `tests/e2e/skin-toggle.spec.ts`
Changed in `packages/ui/src/`: `features/canvas/skins/{index,types}.ts`, `skinConformance.test.tsx`, `skins/gardener/{GardenerOverhead.tsx,plantKinds.ts}`, `layouts/city/CityView.tsx`, `components/{AtmosphereTogglePanel,HeightEncodingSelector,LayerToggle}.tsx`, `indicatorControls.test.tsx`, `pages/WorkspacePage.tsx`, `shared/components/KeyboardShortcutsModal.tsx`, `shared/hooks/{useCanvasUrlSync,useGlobalKeyboardShortcuts}.ts` and their tests; `README.md`

### Deployment

Only the UI changes. No settings, no data, no order.

---

## Dependencies
- 13-9, 13-10, 13-11 (complete gardener), 13-5 (harness to extend)
