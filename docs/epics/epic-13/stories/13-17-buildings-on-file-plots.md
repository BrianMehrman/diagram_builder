# Story 13.17: Buildings on the Plot of Their File

Status: in-progress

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

- [ ] Parser: parent from the file's `exports` edges (AC: 1)
- [ ] Layout: find the file by path when there is no parent (AC: 2)
- [ ] Generated repositories for tests, `layout/testing/repoGraph.ts`
- [ ] Check a real import (AC: 3) and run all checks (AC: 4)

## Dependencies
- None. Comes before 13-6.
