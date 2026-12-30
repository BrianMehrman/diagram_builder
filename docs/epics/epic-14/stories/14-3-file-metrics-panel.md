# Story 14.3: File Metrics Panel

Status: review

## Story

**ID:** 14-3
**Key:** 14-3-file-metrics-panel
**Title:** File Metrics Panel
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-A: Class & Method Detail Panel
**Priority:** MEDIUM

**Depends on:** 14-1 (Task 1 there makes the API return the file `metrics` object)

**As a** developer who selected a file in the 3D world,
**I want** the detail panel to show code quality metrics,
**So that** I can see if a file is large, complex or a hotspot without opening it.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

> **Rechecked 2026-12-29 (after Epic 13).** What changed since 2026-05-16:
>
> - **`properties.metrics` does not reach the UI today.** The parser puts it on the file node (`metrics: analysis.metrics` in `graph-builder.ts`, shape in `analysis/metrics-calculator.ts`), and the storage writes it inside the `n.metadata` JSON, but `getFullGraph` does not read that text for files. 14-1 Task 1 adds it. Until then a file node has only `metadata.loc`, `metadata.complexity` and `metadata.language`.
> - **`metadata.complexity` of a file is the *maximum* complexity** (`complexity: analysis.metrics.maxComplexity`), not the average as the old story said. `averageComplexity` exists only in `metrics`, and is a rounded whole number.
> - **A file's `metadata.label` is the file name only** (`depNode.name` = `path.basename`). The full path is `metadata.path`. Truncate that.
> - `metrics` is **never absent for a parsed or an unparsed file** (an unparsable file gets a placeholder `metrics` with `averageComplexity: 1`, `maxComplexity: 1`, zero counts, plus `properties.parseError`). So "absent" only happens with an old import or old cache, and the numbers of a file with `parseError` must not be shown as real.
> - `loc` counts all lines of the file (blank lines too), not "non-empty lines".
> - `NodeDetails.test.tsx` is in `features/canvas/`.

---

## Context for Implementors

### Data on a file node (what is really there)

```typescript
node.type === 'file'
node.metadata.path                    // the path of the file (use this, not label)
node.metadata.label                   // file name only
node.metadata.loc                     // lines in the file                 — there today
node.metadata.complexity              // MAX complexity of the file        — there today
node.metadata.language                // there today
node.metadata.properties?.metrics     // after 14-1 Task 1:
  { loc, classCount, functionCount, averageComplexity, maxComplexity, maxNestingDepth }  // all numbers
node.metadata.properties?.parseError  // string, after 14-1 Task 1; set when the file could not be parsed
```

### Files to modify
- `packages/ui/src/features/canvas/NodeDetails.tsx` — a branch for `file`
- `packages/ui/src/features/canvas/NodeDetails.test.tsx`

### Files to create
- `packages/ui/src/features/canvas/components/FileMetrics.tsx`
- `packages/ui/src/features/canvas/components/FileMetrics.test.tsx`
- Put the colour and path helpers (`locColor`, `complexityColor`, `truncatePath`) in `components/fileMetricsUtils.ts` with `fileMetricsUtils.test.ts` so the component stays small and the helpers are tested alone.

### Colours (kept from the old story)
LOC: `< 200` green `#4ade80`, `200–499` amber `#fbbf24`, `≥ 500` red `#f87171`. Average complexity: `< 5` green, `5–9` amber, `≥ 10` red (same colours).

---

## Acceptance Criteria

- [x] **AC-1:** A selected file shows a "Metrics" section: LOC, classes, functions, average complexity, max complexity
- [x] **AC-2:** LOC is coloured by the thresholds above
- [x] **AC-3:** Average complexity is coloured by the thresholds above; max complexity is shown as a plain number
- [x] **AC-4:** Class and function counts are plain numbers
- [x] **AC-5:** The path (`metadata.path`) is shown cut from the left when longer than 50 characters: `…/features/canvas/NodeDetails.tsx` (the result is never longer than 50)
- [x] **AC-6:** `metrics` absent (older import) → show `LOC` (from `metadata.loc`) and `Max complexity` (from `metadata.complexity`) when they exist, and the text "More metrics need a new import"; no crash
- [x] **AC-7:** `properties.parseError` is set → show "Could not be parsed" and the error text, and do **not** show complexity or counts (they are placeholders); LOC may still show
- [x] **AC-8:** For file nodes the raw dump leaves out `metrics`, `loc`, `complexity` (the panel shows them) and the raw `path` row
- [x] **AC-9:** The panel is the same in both skins (HTML, no 3D). Nothing in the garden or city view changes
- [x] **AC-10:** Tests next to the source; no `any`; files ≤ 500 lines

---

## Tasks

Each task starts with the failing test.

### Task 1: Helpers (AC: 2, 3, 5) [x]
Tests for `locColor` and `complexityColor` at 199/200/499/500 and 4/5/9/10; `truncatePath` for a short path, a path of exactly 50, a longer one (starts with `…`, length 50). Then implement.

### Task 2: FileMetrics (AC: 1–4, 6, 7) [x]
Props: `{ node: IVMNode }`. Tests: all five metrics with a full `metrics` object; no `metrics` → fallback text; `parseError` → message, no complexity; a value of the wrong type is ignored.

### Task 3: Wire into NodeDetails (AC: 5, 8, 9) [x]
Test in `NodeDetails.test.tsx` for a file node (metrics shown, no `metrics` key in the dump). Then add the branch.

---

## Dev Notes

- Parser fixtures that show the real shape: `packages/parser/src/graph/node-metrics.test.ts` and `large-files.test.ts`.
- The minimal file node for an unparsable file is in `graph-builder.ts` (search `parseError`).

---

## Dev Agent Record

### Completion Notes (2026-12-29)

- `FileMetrics` shows a `Metrics` group (heading via `useId`, a real `dl`/`dt`/`dd`): LOC, Classes, Functions, Average complexity, Max complexity, Path. It stands right below the Type row in `NodeDetails`, as MethodList and MethodSignature do.
- Colour is not the only carrier: LOC and average complexity show the word `low` / `medium` / `high` next to the number and as the `title` of the cell. Colours (WCAG on the panel #1a1f2e): `#4ade80` 9.0:1, `#fbbf24` 9.5:1, `#f87171` 5.9:1; on black (worst case below the translucent panel) 11.1, 11.9, 7.3. A unit test checks >= 4.5 against both.
- `metadata.path` of a file is the **absolute path** of the scanned file (`graph-builder.ts`: `path: file.filePath`, "Absolute file path"; the scanner joins the root with the entry name). So the cut (`…/packages/ui/src/...`, at a `/`, at most 50 characters) is the normal case. The full path is the `title` of the cell and an `sr-only` text; the short text is `aria-hidden`.
- Every field is read by `readFileMetrics` (wrong type, missing, NaN, Infinity, negative are ignored; `metrics`/`properties` of the wrong shape are ignored). With `parseError` only `metadata.loc` stays; counts and complexity are not shown. The error is plain text, cut to 300 characters, wraps (`break-words`) and scrolls above 6rem.
- `NodeDetails.tsx` stays a router: `dumpOf` now uses a lookup `SHOWN_ELSEWHERE` per node type with `metadata` keys (direct) and `properties` keys. For a file: `loc`, `complexity`, `path` and `metrics`, `parseError`.
- Stale test of the old behaviour: `displays node metadata` in `NodeDetails.test.tsx` expected `path:` for a file node; it now uses the class node (a file's path is no longer in the dump).
- Task 3 note: the file `metrics` only exist when the API sends them (14-1 Task 1, done); an old import shows the fallback.

### Checks (review)

- `tests/e2e/method-list.spec.ts` was run with a real import: the metrics arrive and show without scrolling. All 146 Chromium tests pass.
- Not seen in a browser: a file that could not be parsed, and an old import without metrics (unit tests only).

### Test-first record

- `fileMetricsUtils.test.ts` and `FileMetrics.test.tsx` failed first because the modules did not exist; `NodeDetails.test.tsx`: 3 new tests failed first (no `file-metrics`, `loc:`/`path:`/`metrics:` still in the dump).

### File List

- `packages/ui/src/features/canvas/components/fileMetricsUtils.ts` (new)
- `packages/ui/src/features/canvas/components/fileMetricsUtils.test.ts` (new)
- `packages/ui/src/features/canvas/components/FileMetrics.tsx` (new)
- `packages/ui/src/features/canvas/components/FileMetrics.test.tsx` (new)
- `packages/ui/src/features/canvas/NodeDetails.tsx`
- `packages/ui/src/features/canvas/NodeDetails.test.tsx`
- `tests/e2e/method-list.spec.ts`
- `docs/epics/epic-14/stories/14-3-file-metrics-panel.md`
