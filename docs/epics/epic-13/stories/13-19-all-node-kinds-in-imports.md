# Story 13.19: Every Kind of Node in Real Imports

Status: ready-for-dev

## Story

**ID:** 13-19
**Key:** 13-19-all-node-kinds-in-imports
**Title:** Every Kind of Node in Real Imports
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-B: Deterministic Semantic Layout
**Priority:** HIGH - The city can draw these kinds, but no real import contains them

**As a** user,
**I want** interfaces, enums, variables and external libraries to appear when I import a repository,
**So that** the city shows the whole codebase and what it depends on.

**Spec Reference:** `docs/specs/2026-07-07-one-world-two-skins-design.md` — table of node kinds; `docs/specs/2026-12-26-deterministic-layout-plan.md` — "Not in this phase", B

**Decided on 2026-12-26 by the owner:** in scope for this epic. Goes after 13-8 and before 13-9, and is released together with Phase B, because it makes plots larger and so rearranges the city.

---

## Acceptance Criteria

- **AC-1:** Importing a fixture with an exported interface, enum and constant gives one node of each kind, on the plot of its file
- **AC-2:** `import React from 'react'` gives one external library node, however many files import it, with an `imports` edge from each of them. It stands outside the last ring
- **AC-3:** A class that implements an imported interface has an `implements` edge to it. (Drawing it is story 13-18: `useCityFiltering` leaves these edges out)
- **AC-4:** Only top-level variables become nodes; local variables inside functions do not. A constant that holds a function stays a function, as today
- **AC-5:** Adding a second library does not move the first
- **AC-6:** Existing imports still open, without the new kinds
- **AC-7:** The number of nodes and the import time of this repository's packages, before and after, are in the story
- **AC-8:** All four CI checks and the Chromium tests pass, one of them with a real import

---

## Tasks/Subtasks

### Task 1: Parser (AC: 1, 3, 4)
- [ ] Extract interfaces, enums and top-level variables; add `enum` and `variable` to `DependencyNodeType`
- [ ] Add nodes and `exports` edges in `graph-builder.ts`, so that 13-17 finds their file as parent
- [ ] Resolve `implements` to the interface node

### Task 2: External libraries (AC: 2)
- [ ] Call `detectExternalImports` and `infrastructureClassifier` in the import; one node per package
- [ ] Check storage and reading back (`graph-storage.ts`), and all tiers

### Task 3: Layout (AC: 2, 5)
- [ ] External nodes have type `module`, which `useCityFiltering` and `useCityLayout` take for folders: tell them apart
- [ ] Keep libraries in place (`externalZones.ts` divides the circle by their number today)
- [ ] Raise `PLACEMENT_VERSION` from 13-8

### Task 4: Verify (AC: 6, 7, 8)
- [ ] Browser test with a real import; measurements; all checks

---

## Dev Notes

- Found while planning Phase B: `detectExternalImports` has tests but no caller, and `graph-builder.ts` makes only files, classes, functions and methods.
- The exporters and the File tier also read these kinds; check their output.
- The API runs the built parser: build `packages/parser` before importing. New kinds appear after a new import only.

## Dependencies
- 13-17 (parents by `exports` edges), 13-8 (stored placement)
