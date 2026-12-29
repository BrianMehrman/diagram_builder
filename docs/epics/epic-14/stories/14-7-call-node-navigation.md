# Story 14.7: Call Node Navigation (Fly-To)

Status: ready-for-dev

## Story

**ID:** 14-7
**Key:** 14-7-call-node-navigation
**Title:** Call Node Navigation (Fly-To)
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-B: Call Graph Navigation
**Priority:** MEDIUM

**Depends on:** 14-5 (CallRelationships component, whose entries already call `selectNode` and `requestFlyToNode`); 14-2 (parent link); 12.5-6 — done

**As a** developer reading the call relationships panel,
**I want** to click a caller or callee and have the camera fly to it,
**So that** I can follow a call path through the city or the garden.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

> **Rechecked 2026-12-29 (after Epic 13).** What changed since 2026-05-16:
>
> - The flight is no longer in `WorkspacePage`. `requestFlyToNode` sets `pendingFlyToNodeId` (still in the store), and `usePendingFlyTo` (`features/navigation/usePendingFlyTo.ts`) calls `flyToNode(id, layoutPositions.get(id))` and clears the request. `useCameraFlight` and `planFlight` (`features/navigation/flightPlan.ts`) decide where the camera ends.
> - **Where the flight ends depends on the target and the skin.** A file, class or function: outside, 5 up and 10 in front. A **method**: no place of its own in the city layout, so the camera goes **inside the class that holds it**, in front of the room (architect) or the leaf cluster (gardener). Real call targets are functions, classes and methods; callers can also be files (top-level calls) — all of them are covered.
> - A target with no place and no envelope gets no flight; the request is cleared either way (no crash). This already exists and is tested (`usePendingFlyTo.test.ts`, `flightPlan.test.ts`).
> - Because of that, this story adds **no new code** if 14-5 and 14-2 are built as written. It is the end-to-end check, so it stays small.
> - With the camera inside a class, `viewMode` is derived from the camera position (13-13): the panel keeps working; selecting the target replaces the panel content.

---

## Context for Implementors

### Files to modify
- `packages/ui/src/features/canvas/components/CallRelationships.tsx` — only if 14-5 did not call both actions (it should have)
- `packages/ui/src/features/canvas/components/MethodSignature.tsx` — only if the parent link calls fewer than both actions

### Files to create
- `packages/ui/src/features/navigation/callNavigation.test.tsx` — an integration test (the one new file)

No new hooks, store actions or flight logic.

---

## Acceptance Criteria

- **AC-1:** Clicking an entry in "Calls" or "Called by" calls `selectNode(id)` **and** `requestFlyToNode(id)` with that entry's id (both in one click)
- **AC-2:** After the click the target is selected, so the panel shows the target's own calls and callers
- **AC-3:** The parent-class link in `MethodSignature` (14-2) calls both actions too
- **AC-4:** Flight end, tested with `planFlight` for **both skins**: a function target → outside the function; a method target → inside its class, in front of the room (architect) and in front of the leaf cluster (gardener)
- **AC-5:** A target with no layout place and no envelope: nothing is thrown, the pending request is cleared, the camera does not move
- **AC-6:** A call that starts in a **file** (top-level call) can be followed: clicking the file entry flies to the file
- **AC-7:** Tests next to the source; no `any`

---

## Tasks

Each task starts with the failing test.

### Task 1: Integration test (AC: 1, 2, 4, 5, 6)
In `callNavigation.test.tsx`: put a graph with a class holding two methods, a function and a file into the store (`setParseResult`, shapes from `skins/conformanceFixtures.ts` and `interior/interiorFixtures.ts`), with call edges file → function, function → method, method → class. Select the method, render `CallRelationships`, click an entry, then run `usePendingFlyTo` with a fake `flyToNode` and check the arguments, for the garden and for the architect skin.

### Task 2: Parent link (AC: 3)
Add a case to `MethodSignature.test.tsx` if 14-2 did not test both actions.

### Task 3: Fix what the test shows (AC: 1)
Only if Task 1 or 2 fails: add the missing `requestFlyToNode` call.

---

## Dev Notes

- Navigation has no history. Clicking again continues the path; the browser-style back is not part of this story.
- The store fields `pendingFlyToNodeId` and `requestFlyToNode` already exist; do not add anything to `store.ts` (500 lines).
