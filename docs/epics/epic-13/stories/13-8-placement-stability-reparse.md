# Story 13.8: Placement Stability Across Re-Parses

Status: in-progress

## Story

**ID:** 13-8
**Key:** 13-8-placement-stability-reparse
**Title:** Placement Stability Across Re-Parses
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-B: Deterministic Semantic Layout
**Priority:** MEDIUM - Keeps the city memorable as code evolves

**As a** user re-importing a codebase after changes,
**I want** unchanged files/classes to keep their previous positions,
**So that** my spatial memory of the city survives code evolution.

**Spec Reference:** `docs/specs/2026-07-07-one-world-two-skins-design.md` — Deterministic semantic placement / stable across re-parses

---

## Acceptance Criteria

> Changed on 2026-12-26 after measuring today's layout. Build it from `docs/specs/2026-12-26-deterministic-layout-plan.md`; where the tasks below differ, the plan counts.

- **AC-1:** Placements are stored on the server by workspace, source and branch, keyed by path relative to the repository, so everyone who opens an import sees the same city
- **AC-2:** On layout, nodes present in memory keep their district and block slot; only new/removed nodes trigger local reflow within affected blocks
- **AC-3:** Adding one new file to a generated repository of 200 files moves at most 10% of the existing node positions
- **AC-4:** Deleting placement memory (or a schema version bump) falls back cleanly to fresh deterministic layout — no errors, no mixed state
- **AC-5:** A placement is at most 900 KB and the newest 5 per source are kept; damaged data gives a fresh city without an error
- **AC-6:** All four CI checks pass

---

## Tasks/Subtasks

### Task 1: PlacementMemory module (AC: 1, 4, 5)
- [ ] `layout/placementMemory.ts`: `load(rootPath)`, `save(rootPath, positions)`, `SCHEMA_VERSION`, size cap + eviction, corrupt-data guard — all unit tested

### Task 2: Layout integration (AC: 2)
- [ ] Hierarchical layout consults memory before assigning slots; pins known nodes, places new nodes in remaining/appended slots
- [ ] Save updated placements after successful layout

### Task 3: Stability tests (AC: 3, 4)
- [ ] Test: fixture graph + memory → +1 file re-layout moves ≤ 10% of prior nodes
- [ ] Test: schema bump → fresh layout without error

### Task 4: Verify (AC: 6)
- [ ] All four CI checks

---

## Dev Notes

- Server-side persistence (Neo4j position storage via the existing position-update API) is a later enhancement; localStorage keeps this story UI-only. Note it in the epic when picking this up if collaboration needs shared stability sooner.
- Pinning can create district overflow (more pinned nodes than ring slots) — allow blocks to extend the outer ring rather than reshuffling everything.

## Dependencies
- 13-6, 13-7 (stable base layout to remember)
