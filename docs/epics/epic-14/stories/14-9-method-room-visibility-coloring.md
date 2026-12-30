# Story 14.9: Method Room Visibility Coloring — Unified Palette

Status: review

## Story

**ID:** 14-9
**Key:** 14-9-method-room-visibility-coloring
**Title:** Method Room Visibility Coloring — Unified Palette
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-C: Ambient Visibility Encoding
**Priority:** HIGH

**Depends on:** 14-8 (the palette, wired into `VISIBILITY_COLORS` and `methodColor`); 14-1 Task 1 for the `isStatic` data of rooms

**As a** developer looking at the 3D world,
**I want** the floors of a building, the rooms inside it and the leaf clusters inside a tree to use the same colour for each access modifier,
**So that** the visual language is coherent: public blue means public everywhere, private gray means private everywhere.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

> **Rechecked 2026-12-29 (after Epic 13).** What changed since 2026-05-16:
>
> - **The old premise is half right and half wrong.** `MethodRoom.getRoomColor` is gone; rooms (architect) and leaf clusters (gardener) both take their colour from `methodColor()` in `interior/methodLook.ts`, which uses `VISIBILITY_HEX` since 14-8. So the interiors of **both skins already agree**.
> - **Real defect found: the floor bands on the outside of the buildings get no method data in real data.** `ClassBuilding`, `AbstractBuilding`, `InterfaceBuilding` and `BaseClassBuilding` colour floor `i` by `methods[i].metadata.properties.visibility`. Their `methods` come from `methodsByClass`, which `useCityFiltering(graph, …)` builds from `graph.nodes` — and `graph` is the Symbol tier the city is laid out from (`useCityLayout`). **That tier has no method nodes** (the parser puts them in the Detail tier; `interior/methodIndex.ts` says so). So in a real codebase every band falls back to the default (public blue) and visibility is never shown outside. The tests do not see this because their fixtures put methods into the layout graph. `InteriorHost` already solves it by reading the full graph (`parseResult.graph`).
> - Method nodes carry `visibility` (a stored column, default `'public'`), so this data **is** available once the full graph is used. `isStatic` is not (see 14-1), so purple static rooms need 14-1 Task 1.
> - The architect exterior has floor bands; the garden tree exterior has **none** (leaf colours come from the plant look and health). That is a product decision, below.
> - Interface method names are shown inside (no nodes, so no visibility): they use the default colour in both skins.
> - `isV2` and the v1 city are gone; there is one world with two skins.

---

## Context for Implementors

### Files to modify
- `packages/ui/src/features/canvas/layouts/city/useCityFiltering.ts` — `methodsByClass` is built from the full graph: `useCanvasStore((s) => s.parseResult?.graph ?? graph)` then `buildMethodChildMap(full.nodes)` in a `useMemo`. Same pattern as `InteriorHost`. The rest of the hook keeps using the layout graph
- `packages/ui/src/features/canvas/layouts/city/useCityFiltering.test.ts`
- `packages/ui/src/features/canvas/components/buildings/floorBandUtils.test.ts` and `cityViewUtils.test.ts` — only if 14-8 left a value in them

### Files to create
- `packages/ui/src/features/canvas/skins/skinVisibility.test.tsx` — the check that both skins show the palette (see AC-5)

### What the code does now (verified)
- Floor bands: `applyFloorBandColors(geo, floorCount, visibilities, height)` with `visibilities = sortedMethods.map(m => m.metadata?.properties?.visibility)`; a missing entry gives `DEFAULT_VISIBILITY` (public). Materials use `vertexColors` only when `methodCount > 0` and the geometry then has a `color` attribute, so the district colour rule of the project is kept.
- Floor order: `sortMethodsByVisibility` (public bottom → private top), the same order as `methodsByParent`.
- Bands colour by visibility only. A constructor or static method has a room colour of its own (green, purple) but its floor band shows its visibility. This is accepted for now (the bands are about the access surface); do not change it in this story.

---

## Acceptance Criteria

- [x] **AC-1:** With a realistic parse result (methods only in the full graph, as `toRealisticParseResult` in `interior/interiorFixtures.ts` makes it), `useCityFiltering` gives `methodsByClass` with the methods of each class
- [x] **AC-2:** The floor bands of a class with a public, a protected and a private method get the three palette colours in the order public, protected, private (bottom to top); this is tested on the geometry written by `applyFloorBandColors` for a class built from the realistic parse result, not from a layout graph with methods
- [x] **AC-3:** A band and a room of the same visibility have the same colour (the 14-8 colour-space rule: both from `THREE.Color(hex)`)
- [x] **AC-4:** The visibility sort order of the bands equals the order of the rooms (`methodsByParent`)
- [x] **AC-5:** **Both skins:** an architect scene test checks the exterior bands and the interior rooms use the palette; a gardener scene test checks the interior clusters use the same palette for the same methods. Both use the same fixture class (public, protected, private, constructor, static methods)
- [x] **AC-6:** A class with no method nodes (or an older graph) still draws with the default colour, no crash (`methods` undefined)
- [x] **AC-7:** `ClassBuilding` heights and floor counts do not change for a class whose `methodCount` equals its number of method nodes (the usual case); a test pins this
- [x] **AC-8:** No test keeps a fixed old colour value
- [x] **AC-9:** Manual check, once, in each skin: open the diagram_builder codebase, go near a class with mixed methods. City: the outside floors and the rooms inside share the colours. Garden: the clusters inside the tree show the same colours. Write the result in the Dev Agent Record of this file
- [x] **AC-11:** Each floor shows one flat colour with a sharp edge to the next. Today neighbouring floors share their vertices, so a floor fades from its own colour into the next one, and rounding can give a vertex to the wrong floor. Every triangle of a wall has one colour, that of the floor it is in (box, cylinder and cone)
- [x] **AC-10:** Tests next to the source; no `any`; files ≤ 500 lines

---

## Tasks

Each task starts with the failing test.

### Task 1: Full-graph methods for the bands (AC: 1, 6)
Failing test in `useCityFiltering.test.ts`: a realistic parse result → `methodsByClass.get(classId)` has the methods. Then change the hook.

### Task 2: Band colours end to end (AC: 2–4, 7)
Failing test on a real `ClassBuilding` render (or the geometry helper plus the hook output) with the realistic parse result; check bottom floor public, top floor private, and the heights unchanged.

### Task 3: Both skins (AC: 5)
`skinVisibility.test.tsx`, with the harness of `skinConformance.test.tsx` and `interior/interiorFixtures.ts`.

### Task 4: Old values and manual check (AC: 8, 9)

---

## Decision

**Decided by the owner on 2026-12-29:** no. Visibility shows only inside a tree, as recommended below.

**Does the garden show visibility on the outside of a tree?** Today only the inside does (leaf clusters per method). The city shows it outside (floor bands) and inside (rooms), so "both skins show every feature" asks for an answer.

- **Recommendation:** keep the outside of the tree as it is and say so in the legend (14-10: "Leaf clusters inside a tree"). Reason: leaf colour already carries two other things (health: new growth yellow, withering brown; the plant kind), and a third colour code on the same leaves would make all three unreadable.
- **Alternative if the owner wants it:** each tree clump (they come in method order: `methodClumps`/`plantMethodCount` in `skins/gardener/plantGrowth.ts`) is tinted toward `getVisibilityHex(visibility of its method)` by about 30 % before the health shading in `plantItems.ts`; the trees would need the full-graph methods like the bands do. A separate story.

Build only the recommendation.


---

## Dev Agent Record

### Completion Notes (2026-12-29)

- **Hook:** `useCityFiltering` takes `methodsByClass` from `methodsByParent(parseResult?.graph ?? graph)` (the cached, sorted index; one build per graph). The rest of the hook stays on the layout graph. `methodsByClass` is now `MethodIndex` (readonly) in `CityDistricts`, `BuildingFactory`, and `methods` in `ClassBuildingProps` is `readonly IVMNode[]`. `buildMethodChildMap` had no users left and is removed with its tests (and its export in `buildings/index.ts`).
- **AC-11:** `applyFloorBandColors` now returns a **non-indexed** geometry (`toNonIndexed`) and gives each triangle one flat colour: the floor of the y of its middle, clamped to `[0, floorCount-1]` (bottom face = lowest floor, top face = top floor; the middle of a triangle is never on a floor edge, so rounding cannot flip it). It disposes the geometry it was given; the four buildings use the returned one, so `useDispose(geometry)` disposes the right one (`skinDispose.test.tsx` passes). Normals are copied per vertex, so the smooth normals of cylinder and cone are unchanged (tested). Raycasting works (tested). No InstancedMesh or batched path uses this function (grep: only the four buildings).
- **Floors do not change:** new `getBandCount(node, methods)` — the floors follow `methodCount` of the node (as the height does); the method nodes give the count only when the node has none. **When `methodCount` and the number of method nodes differ (old imports):** the number of floors and the height stay those of the node; with fewer nodes than floors the upper floors have the default colour (public), with more nodes than floors only the lowest ones in sort order show. Before this change the floors followed the number of method nodes passed in; in real data that was none (nodes were not passed), so nothing visible changes.
- **Interface:** names only, no nodes: bands stay default colour, no crash (tested for all four buildings with no `methods`).
- Focus, x-ray, transparent walls: the material code is untouched (same props); the wall tests and skin focus/x-ray tests pass.
- AC-5: the interior colours of both skins were already tested in `skinInterior.test.tsx` (`Kinds`); `skinVisibility.test.tsx` adds only the exterior of the architect skin from a realistic parse result. The garden's outside is not changed (decided).
- **AC-9, looked at in a browser on 2026-12-29** with the class `Invoice` of the fixture (public, protected and private methods), not with the whole diagram_builder codebase. City: blue, amber and gray floors with sharp edges, and the same colours in the rooms. Garden: amber and gray clusters inside the tree, the outside unchanged. An import of `packages/parser/src` (114 files) was seen from above only.
- **Review:** the glow of a selected building had the colour of the building and turned protected pink and private blue. With floor bands it is white now (`selectionGlow`). The amber glow while the pointer is over a building is as before.

### Tests that failed first
- `floorBandUtils.test.ts`: 27 failed, because `applyFloorBandColors` returned nothing (no flat colours, no non-indexed geometry).
- `useCityFiltering.test.ts` and `skinVisibility.test.tsx`: written after the helper; I checked afterwards that both fail (`methodsByClass.get('Trio')` undefined / no protected and private colours outside) when the hook reads the layout graph again, then restored the fix. `floorBands.test.tsx` was written after the code and not seen failing.

### Checks (review)
- 146 Chromium tests, 2,842 UI unit tests, type-check, lint and build pass.
- Not measured: frame rate in a very large city (the walls have more vertices now, as floors no longer share them).

### File List
- `packages/ui/src/features/canvas/components/buildings/floorBandUtils.ts` (+ `.test.ts`)
- `packages/ui/src/features/canvas/components/buildings/floorBands.test.tsx` (new)
- `packages/ui/src/features/canvas/components/buildings/{ClassBuilding,BaseClassBuilding,AbstractBuilding,InterfaceBuilding}.tsx`
- `packages/ui/src/features/canvas/components/buildings/{index,types}.ts`
- `packages/ui/src/features/canvas/layouts/city/{useCityFiltering,CityDistricts}.ts(x)` and `useCityFiltering.test.ts`
- `packages/ui/src/features/canvas/views/BuildingFactory.tsx`
- `packages/ui/src/features/canvas/skins/skinVisibility.test.tsx` (new)
