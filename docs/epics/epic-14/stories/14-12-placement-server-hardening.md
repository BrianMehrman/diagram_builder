# Story 14.12: Placement Server: Accept Only What the UI Accepts, and Fewer Ways to Lose a City

Status: review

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
- [x] `packages/api/src/routes/placement.test.ts`: PUT with no `.` district answers 400 (fails today with 200); PUT with version 1 answers 400; no token plus an invalid-JSON body answers 401 (today 400).
- [x] `packages/api/src/services/placement-service.test.ts` (or the existing test file of the service): 7 placements for one source, all with a codebase, GET of the oldest returns `own` (fails today).
- [x] `placementSync` test: a rejected save is tried again (fails today: one call).

### Task 2: One check in core (AC: 1, 2, 3)
- [x] Add the check to `packages/core/src/layout/placement.ts` (no new library; the file is small). Export from `core/src/layout/index.ts` (line 106). Move the range logic out of `parsePlacement` (`placementMemory.ts:83-118`) into it; keep zod for the shape in `placement-schema.ts` and add `.superRefine` that calls the shared check, so that both say the same.
- [x] `placement-service.ts:71-76`: replace a stored placement that fails the check (read `p.data`, check in code, or store a `valid` flag at save time). Choose the simpler; record the choice in the story.

### Task 3: Keep placements whose import exists (AC: 4)
- [x] `placement-service.ts:85-90`: delete only placements that rank above `KEPT_PER_SOURCE` **and** have no `(:Codebase)-[:PARSED_INTO]->(:Repository {id: p.repositoryId})`.

### Task 4: Order of the middleware (AC: 6)
- [x] `index.ts:32-37`: put the API rate limiter and `authenticate` ahead of the placement body parser (`app.use('/api/graph/:repoId/placement', authenticate, express.json(...))`, and the limiter before both). Keep the 100 KB default for other routes (existing test at `placement.test.ts:123`). Check the login limiter too: it also sits after the parsers (line 36) and does not read the body, so it can move up as well.

### Task 5: Retry in the UI (AC: 5)
- [x] `layouts/city/placementSync.ts:49-66`: clear `savedForRef` on a retryable failure; bounded backoff; no retry after 4xx. Keep the file under 500 lines (it is about 70).

### Task 6: Role (AC: 7)
- [x] The role of the user is in the workspace member list: `access-control.ts` parses it; add `assertRepositoryRole(repositoryId, userId, ['owner','admin','editor'])` next to `assertRepositoryAccess`.

### Task 7: Verify (AC: 8, 9)
- [x] Old UI against new API and new UI against old API: reasoned from the code and covered by tests of each side, not run together (see Dev Agent Record, AC-8). All four CI checks: type-check, lint and the three unit suites pass; `format:check` was run on the changed files only.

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

---

## Dev Agent Record

### Completion Notes (2026-12-29)

- **Shared check (AC-1, AC-2).** `findPlacementProblem(value)` (path + message of the first problem, or null) and `isValidPlacement` in `core/src/layout/placement.ts`; no library. It needs `version === PLACEMENT_VERSION`, finite numbers inside `PLACEMENT_LIMITS` (NaN and ±Infinity fail), row shapes, and a `.` district. `parsePlacement` in the UI is now `isValidPlacement(value) ? value : null`; the zod schema keeps the shape, the unknown-field and 4096-character name limits, and a `.superRefine` that calls the same check, so a 400 says e.g. `districts: Missing the center district "."` or `version: Version must be 2`. The one table of good and bad placements is `PLACEMENT_CASES` (`core/src/layout/placementCases.ts`, exported from core so the three tests can share it); core, API schema and UI parser are each tested against it. The zod name limit and the unknown-field rule are stricter than the shared check on purpose (size limits belong to 14-14).
- **Bad stored placement (AC-3), choice: decide in code from `p.data`**, no `valid` flag (nothing to migrate). `savePlacement` does the first-saved-wins `MERGE ... ON CREATE` as before and returns `p.data`. If that is not valid (older version, unreadable JSON, no center) and the new placement is valid, a second statement replaces it only while `p.data` is still the bad value it read: the first `SET p.casLock = true` takes the node lock, so `p.data` is compared after any concurrent save finished; the lock property is removed in the same statement. The stored value is read again and returned. The old "higher version replaces" rule is gone: a stored version 1 is simply bad. `parse` returns null for unreadable JSON or an invalid placement, so GET no longer throws on bad data (`own` null, as the UI would treat it).
- **Kept placements (AC-4).** The delete ranks by `importedAt DESC, repositoryId`, skips 5, and deletes only those with no `(:Codebase)-[:PARSED_INTO]->(:Repository {id: p.repositoryId})`. It matches `workspaceId`, `source` and `branch` of the saved one only. Tests (real Neo4j): 7 imports all keep their placement; with imports gone, only ranks 6+ without an import are deleted; nothing in another workspace, source or branch is touched.
- **Order (AC-6).** `index.ts`: CORS, then the login and API rate limiters, then `app.put('/api/graph/:repoId/placement', authenticate, express.json({limit:'1mb'}))`, then the 100 KB `express.json()` (it skips a body that was already read). The limiter is mounted once, so a request counts once. 401 and 429 answers keep CORS headers and RFC 7807. A body that is not JSON gives 401 (no token) or 429 (over the limit), proving it was not parsed. Login is still limited (tested through the app). The route still has its own `authenticate` (a second cheap JWT check; left in so the router is safe on its own).
- **Role (AC-7).** `assertRepositoryRole(repositoryId, userId, roles?)` next to `assertRepositoryAccess` (which now calls it without roles); one query through a shared `ownersOf` and the existing `parseMembers`. Any owning workspace giving a listed role is enough; missing or unknown role is denied; a non-member gets the same 403 title and detail as before (a member with too low a role gets the detail "Your role in this workspace does not allow this"). PUT asks for `owner`, `admin`, `editor`; GET is unchanged. Tests also cover the real access code through the real app.
- **Retry (AC-5).** `useSavePlacement` retries a network error or a 5xx (`ApiClientError` with status ≥ 500, or any other error) after 2 s, 4 s, 8 s; never after 4xx. `savedForRef` is cleared when a retry is waiting and set again by the next try; a timer ref makes effect re-runs (new graph or city objects) do nothing while a retry waits, and the count is kept per repository in a ref (reset only when another repository is open). The retry timer is cleared on unmount and when another repository opens, and a timer that fires for a repository no longer open (or already own) saves nothing. Saves are never started while one is under way.

### AC-8: what was really checked

- **Really run:** the API against requests shaped like the old UI's save (a valid version-2 placement with the `.` district is accepted: `placement.test.ts`, `placement-order.test.ts`); the new UI code against fakes that answer network error, 400, 401, 403, 413, 500 and 503; the real service against a real Neo4j.
- **Only reasoned, not run:** an old UI build against the new API in a browser, and the new UI against an old API process. Old UI + new API: its saves are valid, so they are accepted; a viewer's save gets 403 and is only logged by the old `.catch`; its failed saves stay as today. New UI + old API: the old API never answers 403, and a 400 for a version 2 body does not occur; a 5xx now gets up to 3 retries, which is harmless. In review: all 146 Chromium tests pass with the new UI and the new API together.

### Checks (2026-12-29)

- core 507 tests, API 689 passed / 46 skipped (the 5 NEO4J_INTEGRATION files), UI 3,011 tests: all pass. Type-check and lint at the root pass. Prettier `--check` passes on every changed file.
- `NEO4J_INTEGRATION=1` on the 5 integration files: placement-service (17), access-control, import-recovery and membership-bypass pass; `graph-storage.integration.test.ts` "replaces the old id-only constraints" fails because the local database has duplicate `Interface` ids from earlier e2e runs (`test-results/...`), so the test's legacy constraint cannot be created. This is the local data, not this story.

### Test-first record

- Route and service tests were adapted or written together with the code in one pass per layer; the core check, the schema and the retry tests were written in the same step as the code, not seen failing first. In review the retry tests were run on the old `placementSync.ts`: 6 fail there. The behaviour they pin down (400 for no center and version 1, 401 before 400, 7 placements kept) fails on the old code by construction.

### Known limits

- With `NODE_ENV=development` a request without a token is the `dev-user` (as before), so there its body is parsed; a bad token gets 401 without parsing.
- A failed save whose answer is not JSON (an HTML 502 from a proxy) makes the client throw a `SyntaxError`, which counts as retryable.
- In React StrictMode (development) the simulated unmount cancels a waiting retry and the remount may start one save immediately; the server keeps the first.

### File List

- `packages/core/src/layout/placement.ts`
- `packages/core/src/layout/placement.test.ts` (new)
- `packages/core/src/layout/placementCases.ts` (new)
- `packages/core/src/layout/index.ts`
- `packages/api/src/index.ts`
- `packages/api/src/routes/graph.ts`
- `packages/api/src/routes/placement.test.ts`
- `packages/api/src/routes/placement-order.test.ts` (new)
- `packages/api/src/routes/membership.test.ts`
- `packages/api/src/services/access-control.ts`
- `packages/api/src/services/access-control.test.ts`
- `packages/api/src/services/placement-service.ts`
- `packages/api/src/services/placement-service.integration.test.ts`
- `packages/api/src/validation/placement-schema.ts`
- `packages/api/src/validation/placement-schema.test.ts` (new)
- `packages/ui/src/features/canvas/layout/placementMemory.ts`
- `packages/ui/src/features/canvas/layout/placementMemory.test.ts`
- `packages/ui/src/features/canvas/layouts/city/placementSync.ts`
- `packages/ui/src/features/canvas/layouts/city/placementSync.test.ts`
- `docs/epics/epic-14/stories/14-12-placement-server-hardening.md`
