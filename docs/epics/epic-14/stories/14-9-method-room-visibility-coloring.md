# Story 14.9: Method Room Visibility Coloring — Unified Palette

Status: ready-for-dev

## Story

**ID:** 14-9
**Key:** 14-9-method-room-visibility-coloring
**Title:** Method Room Visibility Coloring — Unified Palette
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-C: Ambient Visibility Encoding
**Priority:** HIGH

**Depends on:** 14-8 (visibilityPalette.ts must exist and be wired into both METHOD_ROOM_COLORS and VISIBILITY_COLORS)

**As a** developer looking at the 3D city view,
**I want** the method room boxes and floor bands in class buildings to use the same consistent colors for each access modifier,
**So that** the visual language is coherent — public blue means public everywhere, private gray means private everywhere.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

---

## Context for Implementors

### What already exists (before this story)

Both floor bands and method room boxes are **already colored by visibility** — this was implemented in Epic 11. The problem is they use **different color values** for the same visibility level because they came from different constants.

After Story 14-8:
- Floor bands: `floorBandUtils.VISIBILITY_COLORS` → now derives from `VISIBILITY_HEX` via `hexToRgb01`
- Method room boxes: `heightUtils.METHOD_ROOM_COLORS` → now derives from `VISIBILITY_HEX`

Story 14-9's job is to **verify the wire-up is correct end-to-end** and fix any gaps where visibility data isn't flowing through properly.

### Key components that render visibility colors

1. **Floor bands** (`ClassBuilding.tsx` lines ~64–75): calls `applyFloorBandColors(geo, floorCount, visibilities, height)` where `visibilities` is `sortedMethods.map(m => m.metadata?.properties?.visibility)`

2. **Method rooms** (`MethodRoom.tsx` lines ~26–45): `getRoomColor(method)` reads `method.metadata?.properties?.visibility` and looks up `METHOD_ROOM_COLORS[vis]`

3. **Other buildings** (`AbstractBuilding.tsx`, `InterfaceBuilding.tsx`, `BaseClassBuilding.tsx`): all call `applyFloorBandColors` via the same pattern as `ClassBuilding`

### Files to examine and potentially modify
- `packages/ui/src/features/canvas/components/buildings/MethodRoom.tsx`
- `packages/ui/src/features/canvas/components/buildings/floorBandUtils.ts` (already updated in 14-8)
- `packages/ui/src/features/canvas/components/buildings/ClassBuilding.tsx`

---

## Acceptance Criteria

- **AC-1:** After 14-8 is merged, method room boxes (MethodRoom) and floor bands (applyFloorBandColors) use the same hex-derived colors for public/protected/private
- **AC-2:** `getRoomColor()` in `MethodRoom.tsx` uses `METHOD_ROOM_COLORS` which now derives from `visibilityPalette.ts` — no direct hex strings in MethodRoom
- **AC-3:** Floor band `visibilities` array in `ClassBuilding.tsx` correctly maps `sortedMethods` visibility strings — verify the data path from `sortedMethods[i].metadata?.properties?.visibility`
- **AC-4:** A constructor method room renders with `#34d399` (emerald) — check that `isConstructor` detection in `getRoomColor()` still works after the palette change
- **AC-5:** A static method renders with `#a78bfa` (purple) — verify `isStatic` still has a color in `METHOD_ROOM_COLORS.static`
- **AC-6:** No existing `MethodRoom.test.tsx` or `floorBandUtils.test.ts` tests fail. If tests assert specific hex values, update them to use `VISIBILITY_HEX.*` constants from `visibilityPalette.ts`
- **AC-7:** Manual verification: load the diagram_builder repo in city view at LOD 3+ and confirm method room boxes and floor bands on the same building share visually consistent colors

---

## Tasks

### Task 1: Verify getRoomColor still works after 14-8 (AC: 2, 4, 5)

Read `MethodRoom.tsx`'s `getRoomColor()` function:

```typescript
function getRoomColor(method: IVMNode): string {
  const name = (method.metadata.label ?? method.id).split('.').pop() ?? ''
  if (name === 'constructor' || name === '__init__') {
    return METHOD_ROOM_COLORS.constructor   // #34d399 via palette ✓
  }
  if (method.metadata?.properties?.isStatic === true) {
    return METHOD_ROOM_COLORS.static        // #a78bfa via palette ✓
  }
  const vis = method.metadata?.properties?.visibility as string | undefined
  if (vis && vis in METHOD_ROOM_COLORS) {
    return METHOD_ROOM_COLORS[vis as keyof typeof METHOD_ROOM_COLORS]
  }
  return METHOD_ROOM_COLORS.default        // fallback = public blue ✓
}
```

Verify that after 14-8, `METHOD_ROOM_COLORS` still satisfies `keyof typeof METHOD_ROOM_COLORS` indexing. If TypeScript errors appear due to the `as const` change, fix the type assertion in `getRoomColor`.

### Task 2: Verify floor band data path (AC: 3)

In `ClassBuilding.tsx` lines ~64–72, the `visibilities` array is built as:
```typescript
sortedMethods && sortedMethods.length > 0
  ? sortedMethods.map((m) => m.metadata?.properties?.visibility as string | undefined)
  : ...
```

Confirm this maps correctly to keys in the updated `VISIBILITY_COLORS` (which now has `public`, `protected`, `private`, `static`). The fallback for `undefined` values in `applyFloorBandColors` is `DEFAULT_VISIBILITY` (now `hexToRgb01(VISIBILITY_HEX.unknown)`).

No code change needed if the data path is already correct — just verify and document.

### Task 3: Update test assertions (AC: 6)

In `MethodRoom.test.tsx` and `floorBandUtils.test.ts`, find any tests that assert specific hex color strings like `'#60a5fa'` or RGB triplets like `[0.6, 0.8, 1.0]`.

Update them to import from `visibilityPalette.ts`:
```typescript
import { VISIBILITY_HEX, hexToRgb01 } from '../../visibilityPalette'
// Then use: VISIBILITY_HEX.public, hexToRgb01(VISIBILITY_HEX.public)
```

This makes the tests resilient to future palette changes — they test behavior, not hardcoded values.

### Task 4: Smoke test verification note (AC: 7)

Add a comment to the story checklist (or a test) documenting that visual verification was done:
- Start dev server: `./scripts/init.sh` from project root
- Load the diagram_builder codebase
- Navigate to city view, zoom in to LOD 3 on a class building with mixed public/private methods
- Confirm floor bands and method room boxes share the same color scheme

---

## Dev Notes

This story is primarily a verification + test-update story after 14-8 does the heavy lifting. If the existing code is correct (data flows through properly) and tests don't hardcode hex values, this story may be very small.

The main risk is TypeScript type errors in `getRoomColor()` after `METHOD_ROOM_COLORS` changes from a literal const object to one derived at runtime. The `as keyof typeof METHOD_ROOM_COLORS` cast should still work, but verify the TypeScript output.
