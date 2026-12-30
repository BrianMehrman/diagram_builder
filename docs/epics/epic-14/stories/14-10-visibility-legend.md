# Story 14.10: Visibility Legend in Layer Toggle Panel

Status: review

## Story

**ID:** 14-10
**Key:** 14-10-visibility-legend
**Title:** Visibility Legend in Layer Toggle Panel
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-C: Ambient Visibility Encoding
**Priority:** LOW

**Depends on:** 14-9 (the colours are final, and the decision on the garden outside is made)

**As a** developer who does not know the colour coding of the methods,
**I want** a small legend in the layer panel that says what each access colour means, in the words of the skin I am looking at,
**So that** I do not have to guess: blue is public, gray is private.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

> **Rechecked 2026-12-29 (after Epic 13).** What changed since 2026-05-16:
>
> - **There is no `isV2` and no `viewMode !== 'city'` early return in `LayerToggle` any more.** `LayerToggle.tsx` always renders the above-ground and underground toggles, then **one** legend of the overhead edges whose words come from the active skin (`useSkin().texts.overhead`: "Overhead Wires" in the city, "Vines" in the garden). `viewMode` is now derived from the camera (`'city' | 'building' | 'cell'`) and must **not** decide whether a legend shows.
> - Words that differ between skins go in `SkinTexts` (`skins/types.ts`), filled in `skins/index.ts` for each skin — the rule of Epic 13. The legend needs a new `SkinTexts` field; both skins must fill it (the type enforces it).
> - `LayerToggle` is in `RightPanel` and shows for the `basic3d` debug layout too. Visibility colours exist only in the city/garden world (`activeLayout === 'city'`), so the legend shows only there.
> - The colours: after 14-8, `VISIBILITY_HEX` in `visibilityPalette.ts`. The legend uses the same palette as `methodColor`, so what it shows is what the rooms and clusters show (in the garden: the clusters inside a tree; the outside of a tree has no visibility colour, decided in 14-9).
> - `LayerToggle.test.ts` only tests the store; it does not render. A render test is new.
> - Static is left out of the legend (original decision kept): it marks a kind of method, not an access level, and the legend would grow. Constructor stays, as in the old story.

---

## Context for Implementors

### Files to modify
- `packages/ui/src/features/canvas/skins/types.ts` — add to `SkinTexts`:
  ```typescript
  /** The legend of the method colours */
  visibility: { title: string; where: string }
  ```
- `packages/ui/src/features/canvas/skins/index.ts` — architect: `{ title: 'Method Visibility', where: 'Floors and rooms' }`; gardener: `{ title: 'Method Visibility', where: 'Leaf clusters inside a tree' }`. (Change `where` if 14-9's decision tints the outside of the trees.)
- `packages/ui/src/features/canvas/skins/index.test.ts` — the new field is filled for each skin
- `packages/ui/src/features/canvas/components/LayerToggle.tsx` — render `<VisibilityLegend />` after the overhead legend when `activeLayout === 'city'` (read from the store)

### Files to create
- `packages/ui/src/features/canvas/components/VisibilityLegend.tsx`
- `packages/ui/src/features/canvas/components/VisibilityLegend.test.tsx`
- `packages/ui/src/features/canvas/components/LayerToggle.legend.test.tsx` — a render test (the existing `LayerToggle.test.ts` stays as it is)

### Component

Same markup as the overhead legend in `LayerToggle` (`mt-2 border-t border-gray-700 pt-2`, `text-xs`). Entries, in this order: `public`, `protected`, `private`, `constructor`, with the labels Public, Protected, Private, Constructor, and a dot `●` coloured from `VISIBILITY_HEX[key]` (`aria-hidden`). Heading: `useSkin().texts.visibility.title`; a dim second line: `texts.visibility.where`.

---

## Acceptance Criteria

- [x] **AC-1:** In the city layout, `LayerToggle` shows a "Method Visibility" section below the overhead legend, with the skin's own `where` line
- [x] **AC-2** (label of the constructor changed by the owner on 2026-12-29: "Constructor (rooms only)" in the city, because a floor shows the visibility of a constructor; "Constructor" in the garden): Four rows: public (blue), protected (amber), private (gray), constructor (green); each a dot and a label
- [x] **AC-3:** No static row
- [x] **AC-4:** Dot colours come from `VISIBILITY_HEX`; the component has no hex literal
- [x] **AC-5:** **Both skins:** with the architect skin the `where` line says floors and rooms; with the gardener skin it says leaf clusters inside a tree. The four rows and their colours are the same in both. A render test sets each skin (`setActiveSkin`) and checks the text
- [x] **AC-6:** The legend does not show with the `basic3d` layout (`setActiveLayout('basic3d')`)
- [x] **AC-7:** The legend shows whatever the camera is doing (`viewMode` `city`, `building` or `cell`): a test sets `viewMode` and still finds it
- [x] **AC-8:** Switching the skin changes the text without a reload (it reads `useSkin()`)
- [x] **AC-9:** The colours in the legend equal the colours of `methodColor` for the same kinds (a test compares them, so the legend and the scene cannot differ)
- [x] **AC-10:** Tests next to the source; no `any`

---

## Tasks

Each task starts with the failing test.

### [x] Task 1: `SkinTexts.visibility` (AC: 5, 8)
Failing test in `skins/index.test.ts` (each skin has `title` and `where`); then the type and the two skins.

### [x] Task 2: VisibilityLegend (AC: 2–4, 9)
Tests: four entries, labels, no static, colours from `VISIBILITY_HEX` and equal to `methodColor`.

### [x] Task 3: Wire into LayerToggle (AC: 1, 5–7)
Render tests in `LayerToggle.legend.test.tsx`: city layout shows it; basic3d does not; each skin's text; every `viewMode`.

---

## Dev Notes

- Constructor green is also the colour of the call wires in the city (`WIRE_COLORS.calls`). Both rows are labelled, so this is fine; do not change colours here.

---

## Dev Agent Record

### Completion Notes (2026-12-29)

- `SkinTexts.visibility { title, where }` added; architect says "Floors and rooms", gardener "Leaf clusters inside a tree" (text kept as in the story).
- `VisibilityLegend` reads `useSkin().texts.visibility`, shows an `h3` and a `ul` named by it (`aria-labelledby`), four rows (Public, Protected, Private, Constructor) with an `aria-hidden` `●` dot coloured from `VISIBILITY_HEX`. Only the dot is coloured; the label is `text-gray-400`. The heading and the `where` line are `text-gray-400` (the overhead legend uses `text-gray-500`; one step lighter for the dark panel).
- `LayerToggle` renders it after the overhead legend when `activeLayout === 'city'`; it never reads `viewMode`.
- **What the floors draw differs from the rooms for a constructor.** The drawing stays; the row says "Constructor (rooms only)" in the city (`SkinTexts.visibility.constructorLabel`). In detail:
  - Floors (`floorBandUtils.ts`, `applyFloorBandColors`) colour a floor by the method node's `properties.visibility` only, with keys public/private/protected/static. A constructor whose visibility is `public` (or unset) gets a **blue** floor, while its room and leaf cluster (`methodColor`) are **green**. A constructor floor is green only if the visibility value were the word `constructor`, which the parser is not known to set.
  - Likewise a method with `isStatic: true` and visibility `private` has a gray floor but a violet room/cluster (`methodColor` checks `isStatic` first). Static is not in the legend, so this only shows as an unexplained violet.
  - Rooms (`MethodRoom`) and leaf clusters (`GardenerInterior`) both use `methodColor`, so they match the legend for all four kinds (test AC-9 compares them).
- Other tests that render `LayerToggle`: `indicatorControls.test.tsx` and `viewModeControls.test.tsx` (use `getByText('Overhead Wires')` etc.; unaffected, pass); `RightPanel.test.tsx` and the WorkspacePage tests do not count headings or lists, and pass. e2e `tests/e2e/right-panel-controls.spec.ts` only looks for the heading "Tools" by role name; the new `h3` "Method Visibility" does not match that.

### Checks

- All 2,951 UI unit tests, type-check, lint, the build and all 146 Chromium tests pass. Seen in the browser in both skins.

### Test-first record

- Tests were written first and failed for the right reason: `skins/index.test.ts` (no `visibility` field), `VisibilityLegend.test.tsx` (module missing), `LayerToggle.legend.test.tsx` (no heading / text). A first lint error (`Node` undefined) in the test was fixed with `window.Node`.

### File List

- `packages/ui/src/features/canvas/skins/types.ts`
- `packages/ui/src/features/canvas/skins/index.ts`
- `packages/ui/src/features/canvas/skins/index.test.ts`
- `packages/ui/src/features/canvas/components/LayerToggle.tsx`
- `packages/ui/src/features/canvas/components/VisibilityLegend.tsx` (new)
- `packages/ui/src/features/canvas/components/VisibilityLegend.test.tsx` (new)
- `packages/ui/src/features/canvas/components/LayerToggle.legend.test.tsx` (new)
- `docs/epics/epic-14/stories/14-10-visibility-legend.md`
