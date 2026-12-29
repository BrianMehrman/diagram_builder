# Story 14.12: Placement Server: Accept Only What the UI Accepts, and Fewer Ways to Lose a City

Status: ready-for-dev

## Story

**ID:** 14-12
**Key:** 14-12-placement-server-hardening
**Title:** Placement Server Hardening
**Epic:** Epic 14 - Semantic Code Intelligence
**Phase:** Epic 14-D: Follow-ups from the Epic 13 review
**Priority:** LOW - Hard to hit by accident; the harm is a city that is stored wrongly for everybody

**As a** member of a workspace,
**I want** the server to keep only city placements that the app can use, and to keep them as long as their import exists,
**So that** one bad save cannot take the stored city away from the whole workspace.

**Source:** Epic 13 independent review, finding 7 (low). **Read only**: all points were seen in the code and none was reproduced by the reviewer. The writer re-read all five in the code on 2026-12-29 (confirmed below). Nothing was run.

---

## The five points, as read in the code

1. **The server accepts a placement that the UI rejects, and the first one wins.**
   - `packages/api/src/validation/placement-schema.ts:19-31` checks the shape and number ranges. The UI check is `parsePlacement` in `packages/ui/src/features/canvas/layout/placementMemory.ts:104-119`. The UI also needs `version === PLACEMENT_VERSION` exactly (the server accepts any version up to it, `placement-schema.ts:23`) and **a district named `.` (TOP_FOLDER, the center)** (`placementMemory.ts:118`). The server does not check the center.
   - `placement-service.ts:71-76` keeps the first saved placement and replaces it only for a **higher version** (`p.version < $version`). A body without the center, with the current version, is stored (200) and then every client reads `own` as "damaged" (`placementSync.ts:24-27`), plans the city from nothing, tries to save again, and the server keeps the first one. The city is never stored for that import, for everybody.
2. **Viewers can save.** `graph.ts:224` (PUT) only calls `assertRepositoryAccess` (`services/access-control.ts:76-97`), which accepts any member of the workspace, also role `viewer` (`types/workspace.ts:18`).
3. **Only 5 imports per source are kept, also when more still exist.** `placement-service.ts:15` `KEPT_PER_SOURCE = 5`, and lines 85-90 delete the placements ranked 6 and up by `importedAt`, without asking whether the import (the `Codebase` that was parsed into that repository) still exists. The owner of import 6 or older loses `own`; the UI plans from `previous` and saves again, which can delete another one, and the city of an import that is still open can change for some people.
4. **A failed save is not retried.** `placementSync.ts:49-50` sets `savedForRef` **before** the request and `.catch` (line 66) only logs. A network error means no city is stored until the page is reloaded.
5. **The 1 MB body parser runs before the rate limit and before sign-in.** `packages/api/src/index.ts:32` `app.use('/api/graph/:repoId/placement', express.json({ limit: '1mb' }))` is before `createApiRateLimiter` (line 37). Sign-in (`authenticate`) is inside the route (`graph.ts:220`), so a caller with no token can make the server read and parse 1 MB per request, as often as it likes. (`rate-limit.ts` does not read the body, so moving it ahead is safe.)

(The review named four: the rejected shape, viewers, the 5 kept and the retry, with the body parser. Here the viewers are item 2 and the parser item 5.)

---

## Acceptance Criteria

- **AC-1:** One shared check decides what a valid placement is, used by the API and the UI. It lives in `@diagram-builder/core` (next to `PLACEMENT_LIMITS`, `core/src/layout/placement.ts`). It needs version equal to `PLACEMENT_VERSION` for a stored or loaded placement, and a district `.`. A PUT with the current version and no `.` district answers 400 (RFC 7807). The UI's `parsePlacement` calls the same check.
- **AC-2:** A PUT of an older version (1) answers 400 ("version"). Today it is stored. (If the owner wants old versions to be stored, say so; the UI cannot use them.)
- **AC-3:** A stored placement that fails the shared check is replaced by the next valid PUT of the same version. Test: store a bad row directly with the service, PUT a good one, GET returns the good one.
- **AC-4:** With 7 imports of one source whose codebases all still exist, GET `placement` of the oldest one still returns its own placement (today: `own` is null for the 6th and 7th oldest). A placement whose codebase is gone and that ranks 6 or higher is deleted.
- **AC-5:** After a failed save (network error or 5xx) the UI tries again, at most 3 times, after 2 s, 4 s and 8 s. After 400, 401, 403 or 413 it does not retry. `savedForRef` is cleared after a failure that will be retried, and set again on success.
- **AC-6:** A request with no token to `PUT /api/graph/x/placement` with a 1 MB body is answered 401 **without the body being parsed**; one over the rate limit is answered 429 without parsing. Tests use a spy on the parser or a body that is invalid JSON (401 instead of 400 proves it was not parsed).
- **AC-7:** Viewers get 403 (RFC 7807) on PUT and still get 200 on GET. Owner, admin and editor can save.
- **AC-8:** Deployable before the UI: an UI from before this story still works against the new API (its saves are valid, so they are accepted; its failed saves stay as today). The new UI works against the old API (the 400/403 handling is just never used).
- **AC-9:** All four CI checks pass.

---

## Tasks/Subtasks

### Task 1: Failing tests first (AC: 1, 2, 4, 6)
- [ ] `packages/api/src/routes/placement.test.ts`: PUT with no `.` district answers 400 (fails today with 200); PUT with version 1 answers 400; no token plus an invalid-JSON body answers 401 (today 400).
- [ ] `packages/api/src/services/placement-service.test.ts` (or the existing test file of the service): 7 placements for one source, all with a codebase, GET of the oldest returns `own` (fails today).
- [ ] `placementSync` test: a rejected save is tried again (fails today: one call).

### Task 2: One check in core (AC: 1, 2, 3)
- [ ] Add the check to `packages/core/src/layout/placement.ts` (no new library; the file is small). Export from `core/src/layout/index.ts` (line 106). Move the range logic out of `parsePlacement` (`placementMemory.ts:83-118`) into it; keep zod for the shape in `placement-schema.ts` and add `.superRefine` that calls the shared check, so that both say the same.
- [ ] `placement-service.ts:71-76`: replace a stored placement that fails the check (read `p.data`, check in code, or store a `valid` flag at save time). Choose the simpler; record the choice in the story.

### Task 3: Keep placements whose import exists (AC: 4)
- [ ] `placement-service.ts:85-90`: delete only placements that rank above `KEPT_PER_SOURCE` **and** have no `(:Codebase)-[:PARSED_INTO]->(:Repository {id: p.repositoryId})`.

### Task 4: Order of the middleware (AC: 6)
- [ ] `index.ts:32-37`: put the API rate limiter and `authenticate` ahead of the placement body parser (`app.use('/api/graph/:repoId/placement', authenticate, express.json(...))`, and the limiter before both). Keep the 100 KB default for other routes (existing test at `placement.test.ts:123`). Check the login limiter too: it also sits after the parsers (line 36) and does not read the body, so it can move up as well.

### Task 5: Retry in the UI (AC: 5)
- [ ] `layouts/city/placementSync.ts:49-66`: clear `savedForRef` on a retryable failure; bounded backoff; no retry after 4xx. Keep the file under 500 lines (it is about 70).

### Task 6: Role (AC: 7)
- [ ] The role of the user is in the workspace member list: `access-control.ts` parses it; add `assertRepositoryRole(repositoryId, userId, ['owner','admin','editor'])` next to `assertRepositoryAccess`.

### Task 7: Verify (AC: 8, 9)
- [ ] Old UI against new API and new UI against old API, by test or by hand with the existing local stack; note in the PR which one was done. All four CI checks.

---

## Dev Notes

- Files: `api/src/validation/placement-schema.ts`, `api/src/services/placement-service.ts`, `api/src/routes/graph.ts:197-237`, `api/src/index.ts:29-37`, `api/src/services/access-control.ts`, `core/src/layout/placement.ts`, `ui/.../layout/placementMemory.ts:83-119`, `ui/.../layouts/city/placementSync.ts`.
- **Build order:** `core` is built before `api` and `ui` in CI; add the export in `core` first.
- `store.ts` is at exactly 500 lines: this story does not need to touch it.
- RFC 7807 for all errors; `asyncHandler`; Zod. No new library.

### Out of scope
- Replacing the first-saved-wins rule for **valid** placements (it is what makes two people see one city).
- A role model for other routes.
- The size limits (see 14-14).

### Decision (owner)
**Decided by the owner on 2026-12-29:** editors and above may save a placement; viewers only read.

**May viewers save a placement?** Today yes (any member). A placement is derived data: the app makes it from the graph, and the first one saved is kept for everybody. A viewer who opens a new import first would store it. A hostile or broken viewer client could store a valid but silly city for the whole workspace, and that stays until a higher version replaces it.
- **Recommendation:** editors and above may save; viewers read only (403 on PUT, the UI does not retry on 403). Cost: when a viewer is the first to open an import, nothing is stored until an editor opens it; the city is still the same, as it is computed from the same graph.
- Alternative: leave as is and rely on the shared check (AC-1). Cheaper, weaker.

## Deployment

API and core change; the UI change (retry) is optional for the API. **Order:** deploy the API (with core) first, then the UI. Nothing to migrate: stored placements that fail the new check are replaced the next time somebody saves. No settings.

## Dependencies
- None. Shares the limits with 14-14: do 14-12 first, or keep the check free of size limits.
