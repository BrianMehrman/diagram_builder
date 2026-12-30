# Story 14.11: The Last Click on a Codebase Wins

Status: review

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

- [x] **AC-1:** Two clicks on codebase A, then codebase B, where A answers 500 ms after B: the store ends with the graph and placement of B, and `selectedCodebaseId` and the export repository id are B's. A test with controlled promises fails on the current code.
- [x] **AC-2:** The same with B answering first: B is shown (no change from today).
- [x] **AC-3:** A click that starts while a poll is loading wins over that poll, also when the poll answers last. A poll that starts after a click does not replace a city that the click already loaded: a poll with no codebase named keeps the codebase the user selected, when it is still completed.
- [x] **AC-4:** A dropped answer changes nothing: no `setParseResult`, no success notice (`setShowSuccess`), no change of `processingStatus`, no `console.error`.
- [x] **AC-5:** Switching workspace still ends all loads of the old workspace (the existing generation test keeps passing).
- [x] **AC-6:** All four CI checks pass.

---

## Tasks/Subtasks

### Task 1: Failing test first (AC: 1, 2, 4)
- [x] In `packages/ui/src/pages/WorkspacePage.integration.test.tsx` (next to the 5dda751 test): two codebases, the mocks of `graph.getParseResult` return promises that the test resolves by hand; click A, click B, resolve B, then A. Expect B's graph in the store. It must fail on the current code.
- [x] Same with A resolved after B for the placement only (`loadPlacement` slow), to prove the city and its placement stay together.

### Task 2: One counter for the latest load (AC: 1, 3, 4)
**Corrected plan (2026-12-29):** the counter is not raised "after the codebase is chosen" (after `codebases.list`): then the click whose list answers last would win, not the click made last. Only what the user does raises it (a click, or an import that finished), at the start, before the first await. Every load takes the number when it starts and checks it after the list and after the graph/placement. A load the user did not ask for (first page load, poll) raises nothing; it is dropped when a click came after it started, and it loads the user's chosen codebase if that is still completed.
- [x] A `useRef` number in `WorkspacePage.tsx`, raised at the start of every `loadParseResult` call that will fetch a graph (after the codebase is chosen). After the `await` at line 213, drop the answer when the number is no longer the latest. Keep the existing `stale()` check as well.
- [x] Move `setSelectedCodebaseId` / `setSelectedRepositoryId` (lines 207-208) after the check, or set them and also reset them from the winner only. The list and the city must name the same codebase.

### Task 3: Polls keep the user's choice (AC: 3)
- [x] When `loadParseResult` is called without a codebase and the user has already selected one that is still completed, load that one. Test it.

### Task 4: Verify (AC: 5, 6)
- [x] Existing generation tests; all four CI checks.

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

---

## Dev Agent Record

### Completion Notes (2026-12-29)

- `WorkspacePage.tsx` (446 lines): `clickRef` (raised by `handleCodebaseSelected` and by a finished import, before the first await), `chosenRef` (codebase of the latest click) and `shownRef` (codebase on screen). `loadParseResult` takes the click number as a default parameter, so a load without codebase captures it when it starts. `stale()` is the old generation check plus "a later click exists"; it is checked after the list and after graph/placement, and in the `catch` (a dropped load logs nothing).
- `selectedCodebaseId`, `selectedRepositoryId`, `setParseResult` (graph + placement) and `setExportRepositoryId` are now set together, after the graph arrived, by the winner only. Before, the first two were set before the slow request. Consequence: after a click the list marks the new codebase only when its city arrives. Nothing depends on the early mark: collaboration is scoped by `selectedRepositoryId` and must follow the city on screen (the existing "scopes collaboration" test passes).
- A load with no codebase uses `chosenRef` when that codebase is still completed, else the first completed one. A click on a codebase that is not completed, or that fails to load, puts `chosenRef` back to `shownRef`, so the page keeps the old city and the old selection and a later poll does not chase the failed choice.
- A dropped load changes nothing: no list refresh, no `processingStatus`, no notices, no `console.error`.
- A switch of workspace clears `chosenRef` and `shownRef` (generation handling is unchanged).
- Poll that is dropped or fails does not block a click: the `isLoading` guard belongs to polls only.
- **A finished import is a deliberate action, like a click** (found in review: the first version kept the user on the old city after "Import Complete"): `onImportSuccess` raises `clickRef` and sets `chosenRef = null` before `loadWorkspace`, so the load takes the first completed codebase. The API lists codebases newest first, so the new import opens, also after an earlier click on another codebase, and it drops a click still in flight. A click made after it wins over it. `loadWorkspace` now takes the click number when it starts (a default parameter) and passes it on, because it awaits `workspaces.get` before it reaches `loadParseResult`. A failed import load sets nothing: the old city and selection stay, and `chosenRef` stays cleared (a later poll then takes the first completed codebase).
- **Real polls** (the `setInterval` effect, only while the only known codebases are importing) raise nothing and keep the user's choice (AC-3 as written).
- No change in `store.ts` or any other file; `useLatestLoad.ts` was not needed.

### Checks

- `npx vitest run WorkspacePage`: 30 passed. Whole `npx vitest run` in `packages/ui`: 235 files, 3,011 tests passed. `npm run type-check`, `npm run lint` and `prettier --check` on the changed files pass. All 146 Chromium tests pass.

### Test-first record

- The 9 new tests that need the fix failed on the old code first (the older click's graph, list or placement replaced B; a poll replaced the chosen city). The import tests were also run against the old `onImportSuccess`: "opens the new codebase after an earlier click" and "wins over a click still in flight" fail there. The workspace-switch test, the two import-vs-later-click tests and the poll tests pass on old code too: they guard the design. All use hand-resolved promises; the test file's `LeftPanel` mock now records its props so tests can click and read `selectedCodebaseId`.

### File List

- `packages/ui/src/pages/WorkspacePage.tsx`
- `packages/ui/src/pages/WorkspacePage.integration.test.tsx`
- `docs/epics/epic-14/stories/14-11-latest-codebase-click-wins.md`

### Tests of the last-click rule (descriptions)

- Two clicks (B answers first / A answers first), the list of A answering after B, the placement of A slow: B stays, with its placement, selection and export id. A dropped failure logs nothing; a failed winning click keeps the old city and selection; a dropped load shows no error notice.
- Import: opens the new codebase after an earlier click; wins over a click in flight that answers last; a click made after the import started wins, whether the import's list or its graph answers last. The last two use the handler of the page from before the import, because the page shows its spinner (and no panel) while the import load runs, so a user cannot click then. They test the order of the numbers, not a user path. A failed import load leaves the page as it was.
- Real polls (fake timers; the first list holds only a processing codebase): a poll that starts while a click is in flight loads only that click's codebase; a poll that starts before a click is dropped when its list or its graph answers last.
- Cannot happen with the real poll, so not tested: a poll that starts after a click has loaded. A click that completes sets the status `completed`, which ends the polling.
