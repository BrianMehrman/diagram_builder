# Story 13.17: Buildings on the Plot of Their File

Status: review

## Story

**ID:** 13-17
**Key:** 13-17-buildings-on-file-plots
**Title:** Buildings on the Plot of Their File
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-B: Deterministic Semantic Layout
**Priority:** HIGH - Every other story of the phase places files, and today the files are empty

**As a** user,
**I want** each class and function to stand on the plot of its file,
**So that** I can see which file a building belongs to.

**Spec Reference:** `docs/specs/2026-12-26-deterministic-layout-plan.md`, finding 1 and Task 1

---

## Acceptance Criteria

- **AC-1:** The parser sets `parentId` of top-level classes and functions to their file; methods keep their class
- **AC-2:** Imports made before this change also show each building on its file's plot
- **AC-3:** In a real import no shared folder plot is left, and no building is missing or at the origin
- **AC-4:** All four CI checks pass

---

## Tasks/Subtasks

- [x] Parser: parent from the file's `exports` edges (AC: 1)
- [x] Layout: find the file by path when there is no parent (AC: 2)
- [x] Generated repositories for tests, `layout/testing/repoGraph.ts`
- [x] Check a real import (AC: 3) and run all checks (AC: 4)

## Completion Notes (2026-12-26)

- **Cause:** the parser took `parentId` only from `contains` edges, and only methods have those. Classes and functions are linked to their file by `exports` edges, which are now used too. The unit tests missed it because their graphs had the `parentId` that real imports lacked.
- **Existing imports** have no `parentId` stored, so the layout finds the file by path when there is no parent. The city needs no new import. The file tree and breadcrumbs read `parentId` themselves, so they show the file level only after a new import.
- **Checked on this repository's packages, as new and as existing imports:** 1,026 buildings, all on their own file's plot; shared folder plots 0 (32 in `ui` before); none at the origin.
- **New browser test with a real import.** It fails with the layout fix switched off. It passes for an existing import (layout fix only) and for a new one (parser fix only).
- **Checks:** type-check, lint, format and build of the parser pass; 3,946 unit tests and 108 Chromium tests pass.
- **To use it:** the API runs the built parser, so build `packages/parser` before importing (CI and the Docker image do).

**Files:** `packages/parser/src/ivm/ivm-converter.ts` and its test; `packages/ui/src/features/canvas/layout/engines/blockLayoutUtils.ts` and its test; `packages/ui/src/features/canvas/layout/testing/repoGraph.ts` (new); `tests/e2e/buildings-on-plots.spec.ts` (new).

## Dependencies
- None. Comes before 13-6.
