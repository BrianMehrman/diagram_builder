# Story 14.11: The Last Click on a Codebase Wins

Status: ready-for-dev

## Story

**ID:** 14-11
**Key:** 14-11-latest-codebase-click-wins
**Title:** The Last Click on a Codebase Wins
**Epic:** Epic 14 - Semantic Code Intelligence
**Phase:** Epic 14-D: Follow-ups from the Epic 13 review
**Priority:** LOW - Needs two quick clicks; the page then shows a different codebase than the one chosen last

**As a** user with several codebases in a workspace,
**I want** the city of the codebase I clicked last to be the one I see,
**So that** a slow answer for an earlier click cannot replace it.

**Source:** Epic 13 independent review, finding 9 (low). **Read only**: the reviewer saw it in the code and did not reproduce it. The bug is older than Epic 13 (it is on `main` before Epic 13). Commit 5dda751 did not change it.

---

## What was checked in the code (2026-12-29, by the story writer)

**Confirmed by reading:** yes.

- `packages/ui/src/pages/WorkspacePage.tsx:174` `handleCodebaseSelected` calls `loadParseResult(workspace.id, codebaseId)` for every click. It uses the default `generation` (line 181), which is the number of the whole **workspace** page (`generationRef`, line 102). It changes only when the workspace changes or the page is left. Two clicks in the same workspace have the same generation.
- `loadParseResult` (line 181) does `await Promise.all([graph.getParseResult(...), loadPlacement(...)])` at line 213 and then, if the generation still matches (line 217), `setParseResult(result, placement)` (218), `setExportRepositoryId` (219) and `setProcessingStatus('completed')`. Whoever answers last, wins.
- `setSelectedCodebaseId` and `setSelectedRepositoryId` (lines 207 and 208) are set **before** the slow request. So the list highlights click B while the city can still show click A, when A answers last.
- The polling effect (line 131) calls `loadParseResult(id)` without a codebase. That path loads the **first** completed codebase (line 199). While an import is running, a poll can therefore also replace the city of the codebase the user clicked. Same cause, same fix.
- `latestPlacement` in `canvas/openGraph.ts:55` protects only a stored city of the **same** repository (`loaded.repositoryId === current.repositoryId`). It does not help here: A and B are two repositories.

**Not done by the writer:** no browser reproduction.

---

## Acceptance Criteria

- **AC-1:** Two clicks on codebase A, then codebase B, where A answers 500 ms after B: the store ends with the graph and placement of B, and `selectedCodebaseId` and the export repository id are B's. A test with controlled promises fails on the current code.
- **AC-2:** The same with B answering first: B is shown (no change from today).
- **AC-3:** A click that starts while a poll is loading wins over that poll, also when the poll answers last. A poll that starts after a click does not replace a city that the click already loaded: a poll with no codebase named keeps the codebase the user selected, when it is still completed.
- **AC-4:** A dropped answer changes nothing: no `setParseResult`, no success notice (`setShowSuccess`), no change of `processingStatus`, no `console.error`.
- **AC-5:** Switching workspace still ends all loads of the old workspace (the existing generation test keeps passing).
- **AC-6:** All four CI checks pass.

---

## Tasks/Subtasks

### Task 1: Failing test first (AC: 1, 2, 4)
- [ ] In `packages/ui/src/pages/WorkspacePage.integration.test.tsx` (next to the 5dda751 test): two codebases, the mocks of `graph.getParseResult` return promises that the test resolves by hand; click A, click B, resolve B, then A. Expect B's graph in the store. It must fail on the current code.
- [ ] Same with A resolved after B for the placement only (`loadPlacement` slow), to prove the city and its placement stay together.

### Task 2: One counter for the latest load (AC: 1, 3, 4)
- [ ] A `useRef` number in `WorkspacePage.tsx`, raised at the start of every `loadParseResult` call that will fetch a graph (after the codebase is chosen). After the `await` at line 213, drop the answer when the number is no longer the latest. Keep the existing `stale()` check as well.
- [ ] Move `setSelectedCodebaseId` / `setSelectedRepositoryId` (lines 207-208) after the check, or set them and also reset them from the winner only. The list and the city must name the same codebase.

### Task 3: Polls keep the user's choice (AC: 3)
- [ ] When `loadParseResult` is called without a codebase and the user has already selected one that is still completed, load that one. Test it.

### Task 4: Verify (AC: 5, 6)
- [ ] Existing generation tests; all four CI checks.

---

## Dev Notes

- `WorkspacePage.tsx` is 425 lines: a ref and three or four lines fit. If it grows past 480 lines, move the counter into a small hook `pages/useLatestLoad.ts` with its own test.
- No change in `store.ts` (it is at exactly 500 lines).
- Do not try to cancel the HTTP request: dropping the answer is enough and keeps the API client as it is.

### Out of scope
- Aborting requests (needs the API client to take a signal).
- The 2-second poll design and the full-page flow of a running import.
- `latestPlacement`: it stays as it is.

### Open decision
None. (AC-3 says a poll keeps the user's choice; if the owner wants the poll to jump to the newest finished import instead, say so before building.)

## Deployment

UI only. No settings, no data, no order.

## Dependencies
- None.
