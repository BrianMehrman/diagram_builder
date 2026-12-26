# Story 14.10: Visibility Legend in Layer Toggle Panel

Status: ready-for-dev

## Story

**ID:** 14-10
**Key:** 14-10-visibility-legend
**Title:** Visibility Legend in Layer Toggle Panel
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-C: Ambient Visibility Encoding
**Priority:** LOW

**Depends on:** 14-9 (colors must be stabilized before the legend documents them)

**As a** developer unfamiliar with the floor band color coding,
**I want** a small legend in the layer panel explaining what each access modifier color means,
**So that** I don't have to guess — blue means public, gray means private.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

---

## Context for Implementors

### File to modify
- `packages/ui/src/features/canvas/components/LayerToggle.tsx`

### File to create
- `packages/ui/src/features/canvas/components/VisibilityLegend.tsx`
- `packages/ui/src/features/canvas/components/VisibilityLegend.test.tsx`

### Current LayerToggle structure

`LayerToggle.tsx` renders inside `RightPanel.tsx`. It already has an "Overhead Wires" legend section at the bottom (lines ~87–106):

```tsx
{/* Overhead wire legend — v2 only (Story 11-13) */}
{isV2 && (
  <div className="mt-2 border-t border-gray-700 pt-2">
    <p className="text-xs text-gray-500 mb-1">Overhead Wires</p>
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-1.5 text-xs text-gray-400">
        <span style={{ color: WIRE_COLORS['calls'] }}>—</span>
        <span>Calls</span>
      </div>
      ...
    </div>
  </div>
)}
```

The new visibility legend follows the same pattern: a section below the wires legend, inside the `isV2` block, using the same styling.

### Color source

Import from `visibilityPalette.ts` (created in 14-8):

```typescript
import { VISIBILITY_HEX } from '../visibilityPalette'
```

---

## Acceptance Criteria

- **AC-1:** A "Method Visibility" section appears in the LayerToggle panel in v2 city view, below the "Overhead Wires" section
- **AC-2:** The section shows 4 rows: public (blue), protected (amber), private (gray), constructor (green). Each row: a colored dot `●` + label text
- **AC-3:** Static (`#a78bfa` purple) is omitted from the legend — it's a modifier overlay, not a primary visibility tier, and adding it would clutter the legend
- **AC-4:** Colors are sourced from `VISIBILITY_HEX` via `visibilityPalette.ts` — no hardcoded hex in the component
- **AC-5:** Section only renders when `cityVersion === 'v2'` (already inside `isV2` block in LayerToggle)
- **AC-6:** Section does not render in basic3d view (LayerToggle already returns null when `viewMode !== 'city'`)
- **AC-7:** Co-located unit tests

---

## Tasks

### Task 1: Create VisibilityLegend component (AC: 1, 2, 3, 4)

Create `packages/ui/src/features/canvas/components/VisibilityLegend.tsx`:

```typescript
import { VISIBILITY_HEX } from '../visibilityPalette'

const LEGEND_ENTRIES = [
  { key: 'public',      label: 'Public' },
  { key: 'protected',   label: 'Protected' },
  { key: 'private',     label: 'Private' },
  { key: 'constructor', label: 'Constructor' },
] as const

export function VisibilityLegend() {
  return (
    <div className="mt-2 border-t border-gray-700 pt-2">
      <p className="text-xs text-gray-500 mb-1">Method Visibility</p>
      <div className="flex flex-col gap-0.5">
        {LEGEND_ENTRIES.map(({ key, label }) => (
          <div key={key} className="flex items-center gap-1.5 text-xs text-gray-400">
            <span style={{ color: VISIBILITY_HEX[key] }} aria-hidden="true">●</span>
            <span>{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
```

### Task 2: Wire into LayerToggle (AC: 5, 6)

In `LayerToggle.tsx`, inside the `{isV2 && (...)}` block, after the Overhead Wires section:

```tsx
{isV2 && (
  <>
    {/* existing wires legend */}
    <div className="mt-2 border-t border-gray-700 pt-2">
      ...existing wires legend...
    </div>
    {/* new visibility legend */}
    <VisibilityLegend />
  </>
)}
```

Import `VisibilityLegend` at the top of `LayerToggle.tsx`.

### Task 3: Tests (AC: 7)

`packages/ui/src/features/canvas/components/VisibilityLegend.test.tsx`:
- Renders 4 legend entries
- Each entry has the correct label text (Public, Protected, Private, Constructor)
- `static` entry is NOT rendered
- Color dots use colors from `VISIBILITY_HEX` (snapshot or per-entry assertion)

`LayerToggle.test.tsx` (update existing tests if they exist):
- Renders `VisibilityLegend` when `cityVersion === 'v2'`
- Does not render when `viewMode !== 'city'` (existing test should cover this via the early return)
