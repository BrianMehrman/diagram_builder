# Story 14.7: Call Node Navigation (Fly-To)

Status: review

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

- [x] **AC-1:** Clicking an entry in "Calls" or "Called by" calls `selectNode(id)` **and** `requestFlyToNode(id)` with that entry's id (both in one click)
- [x] **AC-2:** After the click the target is selected, so the panel shows the target's own calls and callers
- [x] **AC-3:** The parent-class link in `MethodSignature` (14-2) calls both actions too
- [x] **AC-4:** Flight end, tested with `planFlight` for **both skins**: a function target → outside the function; a method target → inside its class, in front of the room (architect) and in front of the leaf cluster (gardener)
- [x] **AC-5:** A target with no layout place and no envelope: nothing is thrown, the pending request is cleared, the camera does not move
- [x] **AC-6:** A call that starts in a **file** (top-level call) can be followed: clicking the file entry flies to the file
- [x] **AC-7:** Tests next to the source; no `any`

---

## Tasks

Each task starts with the failing test.

### [x] Task 1: Integration test (AC: 1, 2, 4, 5, 6)
In `callNavigation.test.tsx`: put a graph with a class holding two methods, a function and a file into the store (`setParseResult`, shapes from `skins/conformanceFixtures.ts` and `interior/interiorFixtures.ts`), with call edges file → function, function → method, method → class. Select the method, render `CallRelationships`, click an entry, then run `usePendingFlyTo` with a fake `flyToNode` and check the arguments, for the garden and for the architect skin.

### [x] Task 2: Parent link (AC: 3)
Add a case to `MethodSignature.test.tsx` if 14-2 did not test both actions.

### [x] Task 3: Fix what the test shows (AC: 1)
Only if Task 1 or 2 fails: add the missing `requestFlyToNode` call.

---

## Dev Notes

- Navigation has no history. Clicking again continues the path; the browser-style back is not part of this story.
- The store fields `pendingFlyToNodeId` and `requestFlyToNode` already exist; do not add anything to `store.ts` (500 lines).

---

## Dev Agent Record

### Completion Notes (2026-12-29)

- No production change. `callNavigation.test.tsx` (22 tests) renders the real `NodeDetails` (so the real `CallRelationships`) with `usePendingFlyTo`, the real store and a graph made from `interiorNodes` plus a function and a file with call edges. The layout has no entry for any method; only `Single`, `Trio` and the function/file have a place, and `Single`/`Trio` have envelopes (`envelopesOf`).
- AC-1: the click calls `selectNode` and `requestFlyToNode` with the entry's id, from "Calls" and from "Called by"; `flyToNode` gets `(id, layoutPosition)` and `undefined` for a method; the request is cleared.
- AC-2: after the click the panel shows the target's own callers and calls (method, class). **Limit:** the call section is only rendered for methods and classes (14-5, AC-7), so for a function or file target the test checks that the details show and nothing crashes, not call entries. 14-5 was not changed.
- AC-3: already covered by `NodeDetails.test.tsx` ("the parent button selects the parent and requests the flight to it"), which checks both store fields. `MethodSignature.test.tsx` only checks its callback, which is right for that component. No test added.
- AC-4 and AC-6, for both skins: the arguments `flyToNode` received go into `planFlight` with the real envelopes. Function, class and file: outside every envelope, in front of (greater z) and above the target, looking at the layout place. Method: camera and target inside the envelope of its class, camera in front of the target, not in the neighbour class; two methods of one class get different targets; the gardener's target differs from the architect's. One test runs the real `useCameraFlight` and checks the camera inside the class and the method selected.
- AC-5: a function without place and a method whose class has no place or envelope: nothing thrown, request cleared, camera and `isFlying` unchanged (real `useCameraFlight`).
- Tests need `clearWorkspaceData()` as well as `reset()` to clear `parseResult`; store changes are inside `act()`.

### Checks

- Each test was shown to fail by breaking one production line and restoring it (`git diff` of the production files is empty): `requestFlyToNode(id)` or `selectNode(id)` removed from `CallRelationships`; `requestFlyToNode(null)` removed or the layout lookup replaced by `undefined` in `usePendingFlyTo`; the method branch, the `!position` guard, the camera z (`FRONT_MARGIN`) and the skin switch in `planFlight`; either parent-link action removed in `NodeDetails` (existing test).
- Full UI suite 2,951 tests pass; type-check, lint, Prettier and all 146 Chromium tests pass.

### File List

- `packages/ui/src/features/navigation/callNavigation.test.tsx` (new)
- `docs/epics/epic-14/stories/14-7-call-node-navigation.md`
