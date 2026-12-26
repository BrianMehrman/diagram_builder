# Story 14.3: File Metrics Panel

Status: ready-for-dev

## Story

**ID:** 14-3
**Key:** 14-3-file-metrics-panel
**Title:** File Metrics Panel
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-A: Class & Method Detail Panel
**Priority:** MEDIUM

**As a** developer selecting a file node in the 3D view,
**I want** the detail panel to show meaningful code quality metrics,
**So that** I can quickly assess whether a file is large, complex, or a hotspot without opening it.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

---

## Context for Implementors

### Files to modify
- `packages/ui/src/features/canvas/NodeDetails.tsx`

### Files to create
- `packages/ui/src/features/canvas/components/FileMetrics.tsx`
- `packages/ui/src/features/canvas/components/FileMetrics.test.tsx`

### Data available on a file node

```typescript
// node.type === 'file'
node.metadata.label              // full file path e.g. "packages/ui/src/features/canvas/NodeDetails.tsx"
node.metadata.loc                // lines of code (number | undefined)
node.metadata.properties?.metrics  // object | undefined:
  {
    loc: number
    classCount: number
    functionCount: number
    averageComplexity: number
    maxComplexity: number
    maxNestingDepth: number
  }
```

`metrics` comes from the parser's `metrics-calculator.ts`. It may be absent if the file failed to parse.

Also available directly on metadata:
- `node.metadata.loc` — same as `metrics.loc` (duplicated at top level)
- `node.metadata.complexity` — same as `metrics.averageComplexity`

Prefer `metadata.properties.metrics.*` for accuracy; fall back to `metadata.loc` / `metadata.complexity` if `metrics` is absent.

---

## Acceptance Criteria

- **AC-1:** When a file node is selected, the panel shows a "Metrics" section with: LOC, class count, function count, average complexity, max complexity
- **AC-2:** LOC is shown with a color-coded value: green if < 200, yellow if 200–500, red if > 500
- **AC-3:** Average complexity shown with color: green < 5, yellow 5–10, red > 10
- **AC-4:** Class count and function count shown as plain numbers
- **AC-5:** File path shown truncated from the left if > 50 chars: `…/src/features/canvas/NodeDetails.tsx`
- **AC-6:** If `metrics` is absent, show "Metrics unavailable" — no crash
- **AC-7:** Remove the `metrics` key from the raw metadata dump for file nodes — the new section replaces it
- **AC-8:** Co-located unit tests

---

## Tasks

### Task 1: Create FileMetrics component (AC: 1–6)

Create `packages/ui/src/features/canvas/components/FileMetrics.tsx`:

```typescript
import type { IVMNode } from '../../../shared/types'

interface FileMetricsProps {
  node: IVMNode
}

export function FileMetrics({ node }: FileMetricsProps)
```

Color logic:
```typescript
function locColor(loc: number): string {
  if (loc < 200) return '#4ade80'   // green-400
  if (loc < 500) return '#fbbf24'   // amber-400
  return '#f87171'                   // red-400
}

function complexityColor(avg: number): string {
  if (avg < 5) return '#4ade80'
  if (avg < 10) return '#fbbf24'
  return '#f87171'
}
```

Path truncation:
```typescript
function truncatePath(path: string, maxLen = 50): string {
  return path.length > maxLen ? `…${path.slice(-(maxLen - 1))}` : path
}
```

Layout: render as a compact 2-column grid with label on left, colored value on right.

### Task 2: Wire into NodeDetails (AC: 5, 7)

For `selectedNode.type === 'file'`:
- Show truncated path at the top (replace the raw `path` row)
- Render `<FileMetrics node={selectedNode} />` below the type row
- Remove `metrics`, `loc`, `complexity` keys from the raw metadata dump

### Task 3: Tests (AC: 8)

`packages/ui/src/features/canvas/components/FileMetrics.test.tsx`:
- Renders all 5 metrics when `metrics` object is present
- LOC < 200 renders green, 200–500 amber, > 500 red
- Average complexity < 5 renders green, 5–10 amber, > 10 red
- Missing `metrics` property renders "Metrics unavailable"
- `truncatePath` test: path > 50 chars gets `…` prefix; short path unchanged
