# Story 14.8: Visibility Color Constants

Status: review

## Story

**ID:** 14-8
**Key:** 14-8-visibility-color-constants
**Title:** Visibility Color Constants
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-C: Ambient Visibility Encoding
**Priority:** CRITICAL — Prerequisite for 14-9, 14-10

**As a** developer building visibility-aware UI and 3D parts,
**I want** one source of access-modifier colours, as hex and as RGB,
**So that** the method list, the floor bands, the rooms, the leaf clusters and the legend use the same values.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

> **Rechecked 2026-12-29 (after Epic 13).** What changed since 2026-05-16:
>
> - **Three places use colours now, not two.** (1) `METHOD_ROOM_COLORS` in `views/heightUtils.ts` (hex). (2) `VISIBILITY_COLORS` + `DEFAULT_VISIBILITY` in `components/buildings/floorBandUtils.ts` (RGB; used by `applyFloorBandColors` in `ClassBuilding`, `AbstractBuilding`, `InterfaceBuilding`, `BaseClassBuilding` — the **architect exterior** only). (3) `methodColor()` in `interior/methodLook.ts`, which maps a method to a `METHOD_ROOM_COLORS` entry. `methodColor` is used by **both** skins: `MethodRoom` (architect interior) and the cluster in `GardenerInterior`. `MethodRoom.getRoomColor` no longer exists; the old 14-9 text about it is out of date.
> - The tree exterior of the garden (`plantItems.ts`, `Plants.tsx`) has **no** visibility colour (leaf colours come from the plant look, health and indicators). See the Decision in 14-9.
> - **`floorBandUtils.test.ts` does assert the old triplets** (`VISIBILITY_COLORS.public` equals `[0.6, 0.8, 1.0]` and so on, and four `toBeCloseTo` checks in the `applyFloorBandColors` tests). They must change. `cityViewUtils.test.ts` only checks that the colours differ.
> - **Colour space.** Vertex colours in three r170 are read as linear colour; a hex string given to a material is converted from sRGB. If `hexToRgb01` gives `0x60/255` straight to the vertex colours, the floor bands render lighter than the same hex on a room. So `floorBandUtils` must convert with `new THREE.Color(hex)` (`.r .g .b`), not with `hexToRgb01`. `visibilityPalette.ts` stays free of Three.js. Then a floor band and a room of the same visibility look the same.
> - The `in` operator is wrong for these maps: `'toString' in VISIBILITY_HEX` is true. `methodColor` and the planned `getVisibilityHex` must use an own-property check.
> - Static: `isStatic` was not delivered to the UI until 14-1 Task 1, so static rooms were never purple in real data. After 14-1 they are.
> - Constructor green `#34d399` is also the colour of the call wires (`WIRE_COLORS.calls`). Not changed here.

---

## Context for Implementors

### Files to create
- `packages/ui/src/features/canvas/visibilityPalette.ts` — pure TypeScript, no React or Three.js
- `packages/ui/src/features/canvas/visibilityPalette.test.ts`

### Files to modify
- `packages/ui/src/features/canvas/views/heightUtils.ts` — `METHOD_ROOM_COLORS` takes its values from `VISIBILITY_HEX` (same keys, including `default`)
- `packages/ui/src/features/canvas/components/buildings/floorBandUtils.ts` — `VISIBILITY_COLORS` and `DEFAULT_VISIBILITY` come from the palette through `new THREE.Color(hex)`
- `packages/ui/src/features/canvas/components/buildings/floorBandUtils.test.ts` — the old triplets
- `packages/ui/src/features/canvas/interior/methodLook.ts` — own-property check instead of `in`; takes the colour of the palette (`getVisibilityHex`) for visibility keys

### Palette (hex values stay as they are in `METHOD_ROOM_COLORS`)

```typescript
export type VisibilityKey = 'public' | 'protected' | 'private' | 'constructor' | 'static' | 'unknown'

export const VISIBILITY_HEX: Record<VisibilityKey, string> = {
  public: '#60a5fa', // blue-400
  protected: '#f59e0b', // amber-500
  private: '#6b7280', // gray-500
  constructor: '#34d399', // emerald-400
  static: '#a78bfa', // violet-400
  unknown: '#6b7280', // gray-500, no visibility known
}

export function getVisibilityHex(visibility: string | undefined): string {
  return visibility !== undefined && Object.hasOwn(VISIBILITY_HEX, visibility)
    ? VISIBILITY_HEX[visibility as VisibilityKey]
    : VISIBILITY_HEX.unknown
}

```

Note: an unknown or missing visibility on a **method** is shown as public (`methodColor` default and the parser's default `'public'`), not as `unknown` gray. `getVisibilityHex` is for the key as given; callers that want the method default say so (`visibility ?? 'public'`).

---

## Acceptance Criteria

- [x] **AC-1:** `visibilityPalette.ts` exports `VisibilityKey`, `VISIBILITY_HEX`, `getVisibilityHex`
- [x] **AC-2:** `getVisibilityHex` gives the hex of a known key, the `unknown` hex for `undefined`, an unknown word, and for names such as `'toString'` or `'__proto__'`
- [x] **AC-3:** Dropped on 2026-12-29: the planned `hexToRgb01` would have no user, because floor bands convert with `new THREE.Color(hex)`
- [x] **AC-4:** `METHOD_ROOM_COLORS` is removed: `methodColor` reads the palette, so nothing used it any more (found in review)
- [x] **AC-5:** `VISIBILITY_COLORS` in `floorBandUtils.ts` is built from the palette with `new THREE.Color(hex)`, so a floor band and a room of the same visibility show the same colour. A test compares `new THREE.Color(VISIBILITY_HEX.public)` with the colour written by `applyFloorBandColors` for a public floor
- [x] **AC-6:** **Both skins:** `methodColor` returns the palette colour for constructor, static, public, protected, private and no-visibility entries. A scene test for each skin draws the interior of a class with such methods (`interiorGraph` and `toRealisticParseResult` in `interior/interiorFixtures.ts`, drawn through `CityView` as `skinInterior.test.tsx` does) and checks that the material colours in the scene include the palette colour of each kind. So a room and a leaf cluster of the same kind have the same colour
- [x] **AC-7:** `floorBandUtils.test.ts` and any test with a fixed colour value use the palette instead of numbers
- [x] **AC-8:** No React, Three.js or store import in `visibilityPalette.ts`
- [x] **AC-9:** `methodColor` and `getVisibilityHex` do not use the `in` operator
- [x] **AC-10:** No other code keeps its own copy of these six colours (search `60a5fa`, `f59e0b`, `6b7280`, `34d399`, `a78bfa` in `features/canvas` outside tests; the basic3d `NodeRenderer.tsx`, `EdgeRenderer.tsx`, `SpatialOverview.tsx` colours are for node types, not visibility, and stay)
- [x] **AC-11:** Tests next to the source; no `any`

---

## Tasks

Each task starts with the failing test.

### [x] Task 1: Palette (AC: 1–3, 8)
Tests: the six keys; fallbacks including `'toString'`. Then the file.

### [x] Task 2: `METHOD_ROOM_COLORS` (AC: 4)
Test: keys and values equal to the palette; `default` equals public. Then change `heightUtils.ts` (keep `as const`).

### [x] Task 3: Floor bands (AC: 5, 7)
Update the failing triplet tests first (they now describe `new THREE.Color(hex)` values), then change `floorBandUtils.ts`.

### [x] Task 4: `methodColor` (AC: 6, 9)
Tests: every kind; `'toString'` as visibility falls back to the default; the scene test for each skin. Then the change.

### [x] Task 5: Search for copies (AC: 10)
Grep as in AC-10; remove copies that mean visibility.

---

## Dev Notes

- The floor bands get slightly more saturated colours than before (the old triplets were not the hex values). This is intended: one colour for one meaning.
- 14-1 and 14-2 use `methodColor` and `METHOD_ROOM_COLORS`; after this story they get the palette through them, with no change on their side except 14-2's visibility badge, which can import `VISIBILITY_HEX`.

---

## Dev Agent Record

### Completion Notes (2026-12-29)

- Built `visibilityPalette.ts` (`VisibilityKey`, `VISIBILITY_HEX`, `getVisibilityHex` with `Object.hasOwn`; no imports). `Object.hasOwn` fits the ui lib target (ES2022).
- `METHOD_ROOM_COLORS` is deleted (review): its only user, `methodColor`, reads the palette now.
- `floorBandUtils`: `VISIBILITY_COLORS` and the default are built with `new THREE.Color(hex)`; the default stays public. A visibility such as `'toString'` now gets the default (before, `VISIBILITY_COLORS['toString']` was a function).
- `methodLook.ts`: new export `isConstructorMethod(name)` (used by 14-1); `methodColor` uses the palette and an own-property check. `'unknown'` as a visibility on a method is shown as public, like any word that is not a key.
- Tests that failed first: `isConstructorMethod is not a function` (methodLook.test.ts); the palette test failed on the missing import; the six `floorBandUtils` tests failed on the old triplets (e.g. `[0.6, 0.8, 1]` vs the linear `[0.117, 0.376, 0.956]`); three `methodColor` cases failed for `'toString'`, `'__proto__'`, `'hasOwnProperty'` (`in` returned the inherited property).
- Scene tests (both skins, `skinInterior.test.tsx`): a class `Kinds` with a constructor, static, public, protected, private and no-visibility method; the interior of `Kinds` must hold a material of the palette colour of each kind. Proven once by a temporary change (constructor returned the private colour): both skins failed on "constructor"; the change was undone by hand and the file compared with a copy.
- AC-5 check against three r170: `BufferAttribute` vertex colours are used as given (linear); `new THREE.Color('#60a5fa')` converts from sRGB (`ColorManagement` on), so band and room material colour are the same linear value. The buildings use `color="#ffffff"` with `vertexColors`, so the base does not change the band colour. On screen they still differ a little: rooms add the same colour as emissive (0.25/0.3) and are 40% opaque; buildings are lit and not emissive unless selected or hovered.
- `Basic3DNode.test.tsx` and `ClusterLayer.test.tsx` mocked `three` as `{ default: {} }`; with a `THREE.Color` at load in `floorBandUtils` they failed to import. Their mocks now keep the real module (`importOriginal`).
- In the scene test a material colour is still the hex string it was given (the mock renderer), so the test normalises with `new THREE.Color(value).getHex()`, and does not use `instanceof`.
- AC-10: searched `60a5fa`, `f59e0b`, `6b7280`, `34d399`, `a78bfa` in `packages` and `tests`. No other copy means visibility; the others are node types, edge types, hover/selection, signs, collaboration colours, deprecated stripe, wire colours (not changed). `RooftopGarden` tier colours and `TreeRenderer` are not visibility.
- Checks: type-check, lint pass; format:check only warns on the old untracked `.obsidian/*.json` and `tests/e2e/tmp-probe.spec.ts`; ui suite 219 files, 2722 tests pass.

### File List

- packages/ui/src/features/canvas/visibilityPalette.ts (new)
- packages/ui/src/features/canvas/visibilityPalette.test.ts (new)
- packages/ui/src/features/canvas/interior/methodLook.ts
- packages/ui/src/features/canvas/interior/methodLook.test.ts (new)
- packages/ui/src/features/canvas/views/heightUtils.ts
- packages/ui/src/features/canvas/components/buildings/floorBandUtils.ts
- packages/ui/src/features/canvas/components/buildings/floorBandUtils.test.ts
- packages/ui/src/features/canvas/skins/skinInterior.test.tsx
- packages/ui/src/features/canvas/layouts/basic3d/Basic3DNode.test.tsx (mock of three)
- packages/ui/src/features/canvas/layouts/basic3d/ClusterLayer.test.tsx (mock of three)
- docs/epics/epic-14/stories/14-8-visibility-color-constants.md

### Review (2026-12-29)

- `METHOD_ROOM_COLORS` and its tests are deleted, nothing used them any more.
- `tests/e2e/interiors.spec.ts`, "should not dim the class of a searched method", failed: it compared with the selected class, whose glow shows more on the new, darker bands. The city now compares with nothing selected; the limit is the same.
- Seen there, older than this story, not changed: selecting a method marks its plant in the garden, but not its building in the city.
- 146 Chromium tests pass.
