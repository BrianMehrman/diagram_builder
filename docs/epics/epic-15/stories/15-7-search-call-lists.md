# Story 15.7: Open and Search the Call Lists in the Detail Panel

Status: review

## Story

**ID:** 15-7
**Key:** 15-7-search-call-lists
**Title:** Open and Search the Call Lists in the Detail Panel
**Epic:** Epic 15 — Edge Filtering and Search
**Phase:** 15-B: Search
**Priority:** HIGH

**Depends on:** none

**As a** developer who selected a function with many callers,
**I want** to open the whole list and to type a part of a name,
**So that** I can find one specific caller.

**Spec Reference:** `docs/specs/2026-12-31-epic-15-edge-filtering-search.md`

---

## Context for Implementors

- `packages/ui/src/features/canvas/components/CallRelationships.tsx` (14-5) shows "Calls (N)" and "Called by (N)". It shows the first 5 entries (`VISIBLE_ENTRIES`) and a line "…N more" that is not a button.
- In this repository `runQuery` has 37 callers: 32 of them cannot be reached from the panel.
- `callRelations` (`packages/ui/src/features/canvas/components/callRelations.ts`) already returns all entries. Only the display cuts them.
- The panel scrolls as a whole (`NodeDetails.tsx`, `overflow-y-auto`). The shortcuts in `useGlobalKeyboardShortcuts.ts` ignore keys typed in an input.

### Design
- With more than 5 entries, "…N more" becomes a button "Show all N". It opens the list and becomes "Show fewer".
- An open list has a text field above it. An entry stays when its label, or the name of the own method, contains the text. Upper and lower case are the same.
- An open list draws at most 100 entries. When more match, a line says "100 of N. Type to find the others."
- The state is local to a section (`useState`), and starts again for another node.

### Files to modify
- `packages/ui/src/features/canvas/components/CallRelationships.tsx` (173 lines) and `CallRelationships.test.tsx`

---

## Acceptance Criteria

- [x] **AC-1:** 5 or fewer entries: no button and no field, as today
- [x] **AC-2:** 6 or more entries: the first 5 and a button "Show all N". A click shows all entries, up to 100
- [x] **AC-3:** The open list has a text field with a name ("Find in calls", "Find in called by"). It gets the focus when the list opens
- [x] **AC-4:** The field filters by the label of the other node and by the own method name (for a class)
- [x] **AC-5:** The heading keeps the full number. Under the field a line with `role="status"` says how many match, "No match" for none
- [x] **AC-6:** More than 100 matches: 100 entries and the line that says so
- [x] **AC-7:** Each section opens and filters by itself
- [x] **AC-8:** Selecting another node closes the lists and clears the fields
- [x] **AC-9:** A click on an entry selects and flies, as today

---

## Tasks

Each task starts with the failing test.

### [x] Task 1: Open and close (AC: 1, 2, 7, 8)
Change the existing test "shows the first 5 entries and a line with the rest that is not a button": now it is a button.

### [x] Task 2: The field (AC: 3–5, 9)

### [x] Task 3: Many entries (AC: 6)
A node with 150 callers.

---

## Decisions

None open. The edge filter does not change these lists: the panel shows the facts about the selected node.

---

## Dev Notes

- For AC-8, a `key` with the node id on the section is enough.
- The panel lists calls only. Who imports a file is answered by the connection search (15-8, `-> store.ts`).
- The skin plays no part in this panel; no skin test is needed.

---

## Dev Agent Record

### Completion Notes (2026-12-31)
- A closed list and an open one are one state per section: `null` is closed, a string is the text in the field. "Show fewer" therefore also clears the field.
- Each section has a key with the node id, so another node starts closed.
- The status line shows "N matches", "1 match" or "No match". With more than 100 matches the same line reads "100 of N. Type to find the others."
- The list of a file is headed "Top-level calls", so its field is named "Find in top-level calls".
- UI type-check, lint, Prettier and the UI unit tests pass. Not tried in a browser.

### File List
- `packages/ui/src/features/canvas/components/CallRelationships.tsx`
- `packages/ui/src/features/canvas/components/CallRelationships.test.tsx`
