# Story 15.5: Hide Uncertain Calls

Status: review

## Story

**ID:** 15-5
**Key:** 15-5-hide-uncertain-calls
**Title:** Hide Uncertain Calls
**Epic:** Epic 15 — Edge Filtering and Search
**Phase:** 15-A: Filter
**Priority:** LOW

**Depends on:** 15-1

**As a** developer who must be able to trust what is drawn,
**I want** to hide the calls that the parser only guessed from the name,
**So that** each wire I see is a call that is really in the code.

**Spec Reference:** `docs/specs/2026-12-31-epic-15-edge-filtering-search.md`

---

## Context for Implementors

- `resolveCall` (`packages/parser/src/graph/call-resolver.ts`) marks a call `uncertain` when it found the target only because exactly one function or class in the repository has that name.
- The flag reaches the UI on the edges of the **full graph**: `edge.metadata.properties.uncertain`. `packages/ui/src/features/canvas/components/CallRelationships.tsx` shows a `?` for it.
- The drawn edges are aggregated and do **not** have the flag. One drawn edge can stand for several calls, some certain and some not.
- In this repository 143 of 3,025 calls are uncertain.

### Design
- `EdgeFilter` gets `hideUncertain: boolean`, default `false`.
- `certainCallPairs(fullGraph)` in a new file `certainCalls.ts`: the set of `"<source>-><target>"` with at least one call that is not uncertain. Both ends are mapped to the Symbol tier with `resolveFocusNodeId` (`packages/ui/src/features/canvas/hooks/useFocusNodeId.ts`). Made once per graph (`WeakMap`).
- A drawn `calls` edge is hidden when `hideUncertain` is on and its pair is not in the set. Imports and inheritance are never uncertain.

### Files to create
- `packages/ui/src/features/canvas/certainCalls.ts` and `certainCalls.test.ts`

### Files to modify
- `packages/ui/src/features/canvas/edgeFilter.ts`, `edgeFilterStore.ts`, `hooks/useEdgeFilter.ts` and their tests
- `packages/ui/src/features/canvas/components/EdgeTierControls.tsx`: the checkbox "Hide uncertain calls", with the title "Calls that were matched by name only"
- `packages/ui/src/features/canvas/layouts/city/useOverheadEdges.test.ts`

---

## Acceptance Criteria

- [x] **AC-1:** With the checkbox on, a pair whose calls are **all** uncertain is not drawn
- [x] **AC-2:** A pair with one certain and one uncertain call is drawn
- [x] **AC-3:** Imports and inheritance do not change
- [x] **AC-4:** A call without the flag (an older import) counts as certain
- [x] **AC-5:** The set is made once per graph: two calls with the same graph return the same object
- [x] **AC-6:** The detail panel still lists uncertain calls, with the `?`

---

## Tasks

Each task starts with the failing test.

### [x] Task 1: `certainCallPairs` (AC: 1, 2, 4, 5)
Two methods of one class call another class, one certain and one not. A pair with one uncertain call only. A call without `properties`.

### [x] Task 2: The rule and the hook (AC: 1–3)
`useOverheadEdges.test.ts`, with a copy of `callHighlightFixtures` in which the raw call `Trio.open → Single.only` is uncertain: the drawn edge `Trio → Single` goes away, `Trio → Remote` stays.

### [x] Task 3: The checkbox (AC: 6)

---

## Decisions

None open. Do this story late: it hides about 5% of the calls in this repository. The share may be higher in others; this was not measured.

---

## Dev Notes

- The decision is made in the shared hook, so no skin needs a change. The skin test of 15-1 covers that both skins follow the hook.
- If 15-2 is done, `edgeCounts` must follow this part too.

---

## Dev Agent Record

### Completion notes (2026-12-31)

- Tests were written first and failed before the code existed. AC-6 needed no code: its test guards that the detail panel does not use the filter. UI type-check, lint and prettier pass; the UI unit tests pass (244 files, 2948 tests). The browser journeys and Neo4j tests were not run.
- `certainCallPairs` maps both ends as the parser does when it builds the Symbol tier: a method becomes its class, a file or function stays.
- `useFilterContext` adds `certainCalls` to a copy of the cached context, so the drawn edges and the counts follow it. Without a full graph nothing is hidden.
- A drawn edge has the type of most of its references. A pair drawn as `calls` with no certain call is hidden, also when a minority of its references is of another type, as the switch for calls already does.
- The pairs are matched against Symbol-tier ends. A drawn edge that ended at a method (none in the city today) would be hidden.

### File list

All under `packages/ui/src/features/`.

- New: `canvas/certainCalls.ts` and `.test.ts`
- Changed: `canvas/edgeFilter.ts` and `.test.ts`, `canvas/edgeFilterStore.ts` and `.test.ts`, `canvas/hooks/useEdgeFilter.ts`, `canvas/components/EdgeTierControls.tsx`, `canvas/components/EdgeFilterChip.test.tsx`, `canvas/components/CallRelationships.test.tsx`, `canvas/layouts/city/useOverheadEdges.test.ts`, `panels/RightPanel.controls.test.tsx`
