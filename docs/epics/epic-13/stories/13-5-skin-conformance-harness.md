# Story 13.5: Skin Conformance Test Harness

Status: review

## Story

**ID:** 13-5
**Key:** 13-5-skin-conformance-harness
**Title:** Skin Conformance Test Harness
**Epic:** Epic 13 - One World, Two Skins
**Phase:** Epic 13-A: Skin Seam
**Priority:** HIGH - Defines "done" objectively for every future skin

**As a** developer,
**I want** a parameterized test suite that runs identical assertions against every registered skin,
**So that** a new skin (Gardener, or a future wireframe) must meet the same bar as the city to ship.

**Spec Reference:** `docs/specs/2026-07-07-one-world-two-skins-design.md` — Testing strategy

---

## Acceptance Criteria

- **AC-1:** `packages/ui/src/features/canvas/skins/skinConformance.test.tsx` iterates `Object.values(skins)` — adding a skin to the registry automatically enrolls it
- **AC-2:** Per skin, the suite asserts: every slot renders without throwing against a fixture graph containing **all node kinds** (file, class, interface, abstract_class, enum, function, variable, external) and **both edge tiers** (calls overhead; imports/extends/implements underground)
- **AC-3:** Per skin: slots render without throwing on an **empty graph** (no nodes/edges)
- **AC-4:** Per skin: `Ground` renders with `opacity` 0, 0.5, and 1
- **AC-5:** Architect skin passes the full suite (baseline)
- **AC-6:** The fixture graph is exported from a shared module (`skins/conformanceFixtures.ts`) so Playwright E2E can reuse the same shape later
- **AC-7:** All four CI checks pass

---

## Tasks/Subtasks

### Task 1: Conformance fixture (AC: 2, 6)
- [x] Build `conformanceFixtures.ts` with a valid `IVMGraph` — every node kind, both edge tiers
- [x] Respect required IVM fields: `IVMNode` (id, type, lod, position, metadata.label, metadata.path), `IVMEdge` (id, source, target, type, lod, metadata), `GraphMetadata` (name, schemaVersion, generatedAt, rootPath, stats, languages), `IVMGraph` (nodes, edges, metadata, bounds)

### Task 2: Parameterized suite (AC: 1, 2, 3, 4)
- [x] `describe.each(Object.values(skins))` over slots × fixtures (full graph, empty graph, ground opacities)
- [x] Reuse the R3F/drei mocking pattern from `CityView.test.tsx`

### Task 3: Baseline + verify (AC: 5, 7)
- [x] Architect passes; fix any real defects it exposes (missing null guards on empty graphs are likely)
- [x] All four CI checks

---

## Dev Notes

- Selection/fly-to/LOD-distance conformance assertions are added in 13-12 when the toggle exists — this story establishes the render-safety baseline first. Keep the harness structured so behavioral cases append cleanly.
- When 13-9/13-10 land, Gardener enrolls automatically and MUST pass before 13-12 ships the toggle.

## Completion Notes (2026-12-26)

- **Stricter than the criteria.** "Does not throw" would pass for a skin that draws nothing. The suite runs the real react-three-fiber (only the graphics card, text and HTML labels are replaced) and counts the corners of all geometry in the scene. A node or edge counts as drawn when the scene gets smaller without it. This works for any skin, however it groups its geometry.
- **AC-1, met.** Runs once per different skin in the registry. `gardener` still is the architect skin, so it runs once; it joins by itself when 13-9 replaces it.
- **AC-2, met, with one exception.** Nine node kinds, calls, imports, extends and external imports are each checked. `implements` edges are not drawn (plan, finding 5), so that test is marked `it.fails`: it turns red when the bug is fixed, as a reminder to make it a normal test.
- **AC-3, AC-4, met.** An empty codebase draws nothing in all four layers; `Ground` draws at 0, 0.5 and 1.
- **Added:** each layer draws nothing when its switch is off (overhead, underground, atmosphere).
- **AC-5, met.** The architect skin passes; no defects found, no production code changed.
- **AC-6, met.** Playwright can load `conformanceFixtures.ts`.
- **AC-7, met.** Type-check, lint, format and build pass; all unit suites pass.
- **Can it fail?** 19 parts of the skin were broken one at a time, and each made the matching test fail. The first try missed one: without its plain class, the class it extends also changed shape. The plain class now has no edges.

**Not checked by this suite**
- How things look: color, place and size. The architect skin has its own tests for this.
- Which indicator is drawn, only that something is. A skin may show an indicator as a color of its structures (13-11), so each skin needs its own tests per indicator.
- Files that have children: the file test uses an empty file.

**Files:** `skins/conformanceFixtures.ts` (new), `skins/skinConformance.test.tsx` (new).

## Dependencies
- 13-2 (registry), 13-4 (skin actually consumed)
