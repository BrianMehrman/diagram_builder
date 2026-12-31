# Story 15.6: A Narrow Filter Shows Its Calls from Far Away

Status: review

## Story

**ID:** 15-6
**Key:** 15-6-narrow-filter-from-afar
**Title:** A Narrow Filter Shows Its Calls from Far Away
**Epic:** Epic 15 — Edge Filtering and Search
**Phase:** 15-A: Filter
**Priority:** MEDIUM

**Depends on:** 15-2 (counts), 15-4 (path)

**As a** developer who filtered the city down to one folder,
**I want** to see the calls that are left without flying close or selecting something,
**So that** I can look at the connections of a part of the system as a whole.

**Spec Reference:** `docs/specs/2026-12-31-epic-15-edge-filtering-search.md`

---

## Context for Implementors

- Without a selection, a call is drawn only at LOD 4 or closer, and only with an end within 60 units of the camera (`isEdgeVisibleForLod`, `packages/ui/src/features/canvas/views/wireUtils.ts`). From above the city, a path filter therefore shows no calls at all.
- The rule is there because thousands of wires cannot be read or drawn fast. With a small number left, the reason is gone.
- Imports do not need this story: the underground layer has no distance rule.
- The architect draws three objects per overhead edge (`CitySky.tsx`: wire, arrow, ground shadow). 100 calls are about 300 draw calls. The budget test allows 300 near interiors and 600 in x-ray.

### Design
- `isNarrowFilter(filter, counts)` in `edgeFilter.ts`: true when `path` is not empty **and** at most `FAR_CALL_LIMIT = 100` calls pass. The path is needed: without it, every small repository would change.
- In `useOverheadEdges`: with a narrow filter and LOD 2 or more, a call passes the distance rule. LOD 1 draws nothing, as today.
- The count is that of `edgeCounts` (15-2), so the scene and the panel use the same number.
- `isEdgeVisibleForLod` does not change. Basic 3D uses it too.

### Files to modify
- `packages/ui/src/features/canvas/edgeFilter.ts` and `edgeFilter.test.ts`
- `packages/ui/src/features/canvas/layouts/city/useOverheadEdges.ts` and `useOverheadEdges.test.ts`
- `packages/ui/src/features/canvas/components/EdgeTierControls.tsx`: one line of text
- `packages/ui/src/features/canvas/skins/skinDrawBudget.test.tsx`

---

## Acceptance Criteria

- [x] **AC-1:** Path filter set, at most 100 calls left, LOD 2 or 3, nothing selected: all of these calls between folders are drawn, at any distance
- [x] **AC-2:** Path filter set, 101 calls left: drawn as today
- [x] **AC-3:** No path filter: drawn as today, also in a repository with fewer than 100 calls
- [x] **AC-4:** LOD 1: no calls
- [x] **AC-5:** With a path filter and more than 100 calls between folders left, the panel says: "Too many calls to draw from far away. Make the path longer, or select something." With 100 or fewer it does not
- [x] **AC-6:** 100 such calls add at most 300 draw calls in each skin (`skinDrawBudget.test.tsx`)
- [x] **AC-7:** Moving the camera at LOD 2 does not make a new list of edges

---

## Tasks

Each task starts with the failing test.

### [x] Task 1: `isNarrowFilter` (AC: 1–3)
Limits: 0, 100 and 101 calls; with and without a path.

### [x] Task 2: The hook (AC: 1–4, 7)

### [x] Task 3: The text (AC: 5)

### [x] Task 4: The budget (AC: 6)
100 calls between two folders, a path filter, LOD 2 with the manual override on. Without the override `useLodCalculator` sets the level again on the first frame.

---

## Decisions

- **Open, owner (D7):** do this at all, and with a limit of 100. Recommended: yes. If the answer is no, drop the story; no other story needs it.

---

## Dev Notes

- A whole large city can be more than 200 units away, which is LOD 1. Then the calls appear after zooming in a little. That is the limit of this story; do not change the levels.

---

## Dev Agent Record

### Completion Notes (2026-12-31)

- `isNarrowFilter` and `FAR_CALL_LIMIT` are in `edgeFilter.ts`. `useOverheadEdges` and the panel use it with the counts of `useEdgeCounts`, which now keeps the last count of each graph so that several readers count once.
- Draw calls with 100 calls at LOD 2: architect 207 → 507 (+300, at the limit of AC-6), gardener 207 → 210 (+3).
- The count includes calls inside one folder, which are not drawn without a selection. So the panel can say "Too many calls" when fewer than 100 would be drawn.
- `isEdgeVisibleForLod` is not changed.
- UI type-check, lint, Prettier and the UI unit tests (2,949) pass. Not run here: the Neo4j and browser tests.

### After the review of the epic (2026-12-31)

- The limit of 100 now counts only the calls the city draws with nothing selected, so without those inside one folder. The rule is `cityEdges` (`layouts/city/cityEdges.ts`), used by `useCityFiltering` and by `useFarCallCount` (`hooks/useEdgeCounts.ts`). A selection does not switch the narrow state.
- `isNarrowFilter` takes this number. The "Too many calls" line stands in a `role="status"` region that is always there.
- This replaces the note above that the count includes calls inside one folder.

### File List

All below `packages/ui/src/features/canvas/`:

- `edgeFilter.ts`, `edgeFilter.test.ts`
- `hooks/useEdgeCounts.ts`
- `layouts/city/useOverheadEdges.ts`, `useOverheadEdges.test.ts`
- `components/EdgeTierControls.tsx`, `EdgeTierControls.test.tsx` (new)
- `skins/farCallFixtures.ts` (new), `skins/skinDrawBudget.test.tsx`
