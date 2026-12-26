# Story 14.8: Visibility Color Constants

Status: ready-for-dev

## Story

**ID:** 14-8
**Key:** 14-8-visibility-color-constants
**Title:** Visibility Color Constants
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-C: Ambient Visibility Encoding
**Priority:** CRITICAL — Prerequisite for 14-9, 14-10

**As a** developer building visibility-aware UI and 3D components,
**I want** a single canonical source of access modifier colors in both hex and RGB formats,
**So that** the method list panel, floor band coloring, and legend all use the same values without duplication.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

---

## Context for Implementors

### Problem: Two inconsistent color sources exist today

**Source 1: `METHOD_ROOM_COLORS` in `packages/ui/src/features/canvas/views/heightUtils.ts` (hex strings)**
```typescript
export const METHOD_ROOM_COLORS = {
  public: '#60a5fa',      // blue-400
  protected: '#f59e0b',   // amber-400
  private: '#6b7280',     // gray-500
  constructor: '#34d399', // emerald-400
  static: '#a78bfa',      // purple-400
  default: '#60a5fa',
} as const
```
Used by: `MethodRoom.tsx` (`getRoomColor`), and will be used by `MethodList.tsx` (14-1) and `MethodSignature.tsx` (14-2).

**Source 2: `VISIBILITY_COLORS` in `packages/ui/src/features/canvas/components/buildings/floorBandUtils.ts` (RGB triplets)**
```typescript
export const VISIBILITY_COLORS: Record<string, [number, number, number]> = {
  public: [0.6, 0.8, 1.0],      // ≈ #99ccff (DIFFERENT from #60a5fa)
  private: [0.3, 0.3, 0.35],    // ≈ #4d4d59 (DIFFERENT from #6b7280)
  protected: [0.8, 0.7, 0.4],   // ≈ #ccb266 (DIFFERENT from #f59e0b)
  static: [0.6, 0.8, 1.0],
}
```
Used by: `applyFloorBandColors()` in ClassBuilding, AbstractBuilding, InterfaceBuilding, BaseClassBuilding.

The floor bands and method room boxes currently render with **different colors** for the same visibility level. This story unifies them.

### Files to create
- `packages/ui/src/features/canvas/visibilityPalette.ts` — the single source of truth
- `packages/ui/src/features/canvas/visibilityPalette.test.ts`

### Files to modify
- `packages/ui/src/features/canvas/views/heightUtils.ts` — `METHOD_ROOM_COLORS` imports from palette
- `packages/ui/src/features/canvas/components/buildings/floorBandUtils.ts` — `VISIBILITY_COLORS` derives from palette

---

## Acceptance Criteria

- **AC-1:** `visibilityPalette.ts` exports `VISIBILITY_HEX: Record<VisibilityKey, string>` with hex color strings
- **AC-2:** `visibilityPalette.ts` exports `getVisibilityHex(visibility: string | undefined): string` — returns the hex for a known key, or the `unknown` fallback for anything else
- **AC-3:** `visibilityPalette.ts` exports `hexToRgb01(hex: string): [number, number, number]` — converts hex to normalized [0,1] RGB for Three.js vertex colors
- **AC-4:** `METHOD_ROOM_COLORS` in `heightUtils.ts` is updated to derive from `VISIBILITY_HEX`
- **AC-5:** `VISIBILITY_COLORS` in `floorBandUtils.ts` is updated to derive from `VISIBILITY_HEX` via `hexToRgb01`
- **AC-6:** After this change, floor bands and method room boxes use the **same base colors** for the same visibility level
- **AC-7:** The `VisibilityKey` type covers: `'public' | 'protected' | 'private' | 'constructor' | 'static' | 'unknown'`
- **AC-8:** `visibilityPalette.ts` has no React, Three.js, or other framework imports — pure TypeScript utility
- **AC-9:** Co-located unit tests

---

## Tasks

### Task 1: Create visibilityPalette.ts (AC: 1, 2, 3, 7, 8)

```typescript
// packages/ui/src/features/canvas/visibilityPalette.ts

export type VisibilityKey = 'public' | 'protected' | 'private' | 'constructor' | 'static' | 'unknown'

export const VISIBILITY_HEX: Record<VisibilityKey, string> = {
  public:      '#60a5fa',  // blue-400    — open API surface
  protected:   '#f59e0b',  // amber-400   — extensible internals
  private:     '#6b7280',  // gray-500    — hidden implementation
  constructor: '#34d399',  // emerald-400 — lifecycle / initialization
  static:      '#a78bfa',  // purple-400  — class-level, not instance
  unknown:     '#6b7280',  // gray-500    — no visibility info
} as const

export function getVisibilityHex(visibility: string | undefined): string {
  if (visibility && visibility in VISIBILITY_HEX) {
    return VISIBILITY_HEX[visibility as VisibilityKey]
  }
  return VISIBILITY_HEX.unknown
}

export function hexToRgb01(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255
  const g = parseInt(hex.slice(3, 5), 16) / 255
  const b = parseInt(hex.slice(5, 7), 16) / 255
  return [r, g, b]
}
```

### Task 2: Update METHOD_ROOM_COLORS in heightUtils.ts (AC: 4)

```typescript
// packages/ui/src/features/canvas/views/heightUtils.ts
import { VISIBILITY_HEX } from '../visibilityPalette'

export const METHOD_ROOM_COLORS = {
  public:      VISIBILITY_HEX.public,
  protected:   VISIBILITY_HEX.protected,
  private:     VISIBILITY_HEX.private,
  constructor: VISIBILITY_HEX.constructor,
  static:      VISIBILITY_HEX.static,
  default:     VISIBILITY_HEX.public,
} as const
```

No other changes to `heightUtils.ts` — only the color values change.

### Task 3: Update VISIBILITY_COLORS in floorBandUtils.ts (AC: 5, 6)

```typescript
// packages/ui/src/features/canvas/components/buildings/floorBandUtils.ts
import { VISIBILITY_HEX, hexToRgb01 } from '../../visibilityPalette'

export const VISIBILITY_COLORS: Record<string, [number, number, number]> = {
  public:    hexToRgb01(VISIBILITY_HEX.public),
  protected: hexToRgb01(VISIBILITY_HEX.protected),
  private:   hexToRgb01(VISIBILITY_HEX.private),
  static:    hexToRgb01(VISIBILITY_HEX.static),
}
```

The `DEFAULT_VISIBILITY` constant below it should also reference the palette:
```typescript
const DEFAULT_VISIBILITY: [number, number, number] = hexToRgb01(VISIBILITY_HEX.unknown)
```

### Task 4: Tests (AC: 9)

`packages/ui/src/features/canvas/visibilityPalette.test.ts`:
- `getVisibilityHex('public')` returns `'#60a5fa'`
- `getVisibilityHex('private')` returns `'#6b7280'`
- `getVisibilityHex('constructor')` returns `'#34d399'`
- `getVisibilityHex(undefined)` returns `'#6b7280'` (unknown fallback)
- `getVisibilityHex('nonsense')` returns `'#6b7280'` (unknown fallback)
- `hexToRgb01('#ff8000')` returns `[1, 0.502..., 0]` (within 0.005 of exact)
- `hexToRgb01('#000000')` returns `[0, 0, 0]`
- `hexToRgb01('#ffffff')` returns `[1, 1, 1]`

Regression: existing `floorBandUtils.test.ts` tests should still pass (colors change but the tests likely don't assert specific hex values — verify).

---

## Dev Notes

The color values in `VISIBILITY_HEX` are kept as `METHOD_ROOM_COLORS` hex values since those were intentionally chosen and are already in use. The `floorBandUtils.VISIBILITY_COLORS` RGB values are replaced — this is a visual change (floors become slightly more saturated/shifted). The change is intentional: consistent colors > pixel-perfect preservation of the old imprecise values.

The `as const` on `VISIBILITY_HEX` ensures TypeScript infers literal types on the values, so `METHOD_ROOM_COLORS` still satisfies `Record<string, string>` while keeping type narrowing.
