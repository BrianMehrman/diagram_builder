# Deterministic Layout (Phase 13-B) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The same repository always gives the same city, files that use each other stand close together, and a new import moves only what changed.

**Architecture:** The layout works with paths relative to the repository instead of node ids. Plots are ordered by coupling and placed in rows across each ring, with spare room. The placement of an import is stored on the server and is the starting point for the next import of the same source.

**Tech Stack:** TypeScript, React 19, Zustand, Express, Neo4j, Vitest, Playwright. No new libraries.

**Spec:** `docs/specs/2026-07-07-one-world-two-skins-design.md`, "Deterministic semantic placement"
**Stories:** 13-6, 13-7, 13-8 in `docs/epics/epic-13/stories/`, and a new 13-17 (Task 1)

**Status:** waiting for review. Nothing here is built.

## Decisions for the reviewer

The tasks are written for the recommended choice.

1. **Fix the plots first (new story 13-17).** In real imports no building stands on the plot of its own file (finding 1). Recommended: yes, as Task 1. Without it, 13-7 and 13-8 arrange empty plots.
2. **Replace the refinement instead of extending it (13-7).** It already runs, and it pushes plots on top of each other (finding 3). Recommended: order the plots by coupling, in rows. Cost: the city gets 12-47% wider, and coupled files stand farther apart than today, because today they partly overlap.
3. **Small folders get one plot per file.** Today a folder with 1-3 files is drawn as one shared plot, and a fourth file rebuilds it. Recommended: always one plot per file.
4. **Store the placement on the server, not in the browser (13-8).** With browser storage, two people can see different cities for the same import. Saved viewpoints, shared links and other people's cameras are plain coordinates, so they would point at the wrong place. Recommended: server. Choosing the browser replaces Task 6 with a localStorage module and changes only the load and save calls in Task 7.

**Good to know:** Phase B rearranges every city once. Viewpoints and links saved before it will point at the wrong place.

## Findings (2026-12-26, checked at `0835c8f`)

Measured by running the real parser and layout on this repository's own packages.

1. **Buildings are not on their file's plot.** The parser sets `parentId` only for methods. Classes and functions have none, so the layout puts all of a folder's buildings on one extra plot at the end of its arc. In `packages/ui/src`: 0 buildings on file plots, 582 on 32 shared plots, up to 61 on one. The unit tests use graphs that do have `parentId`, so they pass.
2. **The layout depends on the order of the nodes and on the folder of the import.** Shuffling the input moves 24-40% of the nodes. The refinement takes its random seed from node ids, which contain the absolute path, and Git clones go to a randomly named folder: 24-40% move, up to 10 units. The API also reads nodes and edges without `ORDER BY`. There is no `Math.random` in the layout. `localeCompare` without a locale depends on the browser's language.
3. **The refinement is not optional today (13-7, AC-1 is wrong).** It runs for every folder with more than 3 files. It counts only file-to-file imports, not calls, and causes most overlaps:

   | Package | Overlapping plot pairs today | Same, without refinement |
   |---|---|---|
   | ui (456 files) | 183 | 16 |
   | parser (108 files) | 55 | 4 |
   | api (112 files) | 61 | 6 |

4. **13-7 AC-3 cannot be measured as written.** Every folder of `medium-ts-repo` has at most 3 files, so nothing is refined there. The limit is also too easy: without any refinement the ratio is already 0.45-0.57, below the required 0.8.
5. **One new file moves most of the city.** Tried in every folder: the median is 30% (ui), 92% (api) and 97% (parser) of the nodes. Every ring is divided by file count.
6. **13-8 AC-1 cannot use `rootPath`.** It is the random clone folder for Git imports, and every import creates a new repository id. Source and branch of the codebase are stable. 13-8 AC-3 also needs a larger fixture: one folder of `medium-ts-repo` is over 10% of it.
7. **A prototype of the design below** gave:

   | Package | Overlaps | City radius, today → new | Coupling distance compared with path order | One new file moves |
   |---|---|---|---|---|
   | ui | 0 | 215 → 241 | 0.58 | 0% |
   | parser | 0 | 115 → 158 | 0.93 | 0% |
   | api | 0 | 114 → 168 | 0.78 | 0% (1 of 20 tries had no room and rearranged) |

   With 10% new files, 23 of 24 tries moved nothing. The layout takes under 10 ms.

**Seen on the way, not part of this plan:** imports never create external libraries (`detectExternalImports` is not called), interfaces, enums or variables, so the city never shows them; and there are no folder groups, so edges inside one folder are drawn although `useCityFiltering` means to hide them.

## Changes to the acceptance criteria

| Story | Now | Proposed |
|---|---|---|
| 13-17 | - | New: every class and function stands on the plot of its file, also for existing imports |
| 13-6 AC-1 | sort by `metadata.path`, then `id` | sort by path relative to the repository, by character code |
| 13-6 AC-3 | same input, shuffled input | also: the same repository in another folder |
| 13-7 AC-1 | refinement is a standard stage | the refinement is replaced by ordering; no two plots overlap |
| 13-7 AC-3 | ratio < 0.8 on `medium-ts-repo` | coupling distance at most 0.8 of path order, on a generated repository |
| 13-7 AC-5 | under 2x the old time | 5,000 files in under 1 second |
| 13-8 AC-1, AC-5 | localStorage by `rootPath`, 500 KB, oldest removed | server, by workspace, source and branch; 900 KB; newest 5 kept |
| 13-8 AC-3 | medium fixture | generated repository of 200 files |

## Global Constraints

- Before every push: `npm run type-check`, `npm run lint`, `npm run format:check`, `npm test`
- No `any`, no `!`; `exactOptionalPropertyTypes` needs conditional spreads; files under 500 lines (`radialCityLayout.ts` has 602: Task 4 must bring it under)
- API errors in RFC 7807 format, through the existing error classes; `authenticate` and `assertRepositoryAccess` on every new route
- New store fields also go into `reset()` and `clearWorkspaceData()`
- Layout code imports nothing from `skins/`; both skins get the same positions
- basic3d is frozen: do not change its layout
- One branch, `feat/epic-13-one-world-two-skins`; commit per task; do not push

## Review Focus

- A folder is renamed or files move to another folder: those files are new, the rest stays (Task 5)
- A file grows until its plot no longer fits: only that file moves (Task 5)
- Stored data is damaged, or from another version: a fresh city, no error (Task 5, Task 7)
- Two people open a new import at the same time: both see the same city, the first one saved wins (Task 6)
- A folder with 2,000 files, or a plot of the largest size (20): no freeze, no overlap (Task 3, Task 4)

## File Structure

All paths below `packages/ui/src/features/canvas/layout/` unless stated.

| File | Responsibility |
|---|---|
| `engines/layoutKeys.ts` (new) | Relative paths, folder, depth, ordering |
| `engines/couplingOrder.ts` (new) | How strongly files are coupled, and their order |
| `engines/districtPlacement.ts` (new) | Rings, arcs and rows: a fresh city |
| `placementMemory.ts` (new) | The stored format, and a city built from an earlier one |
| `testing/repoGraph.ts` (new) | Generated repositories for tests |
| `engines/radialCityLayout.ts` | Puts these together; keeps the external zones |
| `engines/proximityRefinement.ts` | Deleted in Task 4 |
| `packages/api/src/services/placement-service.ts` (new) | Reads and writes placements |

---

### Task 1: Buildings stand on the plot of their file (Story 13-17)

**Files:**
- Create: `docs/epics/epic-13/stories/13-17-buildings-on-file-plots.md`; add it to `sprint-status.yaml` before 13-6
- Create: `testing/repoGraph.ts`
- Modify: `packages/parser/src/ivm/ivm-converter.ts` (step 2.5), `engines/blockLayoutUtils.ts` (`buildFileBlockHierarchy`)
- Test: `ivm-converter.test.ts`, `blockLayoutUtils.test.ts`

**Interfaces:**
- Produces: `createRepoGraph(options: RepoGraphOptions): IVMGraph`, used by Tasks 2-5

```ts
export interface RepoGraphOptions {
  /** Default '/repo' */
  rootPath?: string
  /** Files with their functions; keys are relative paths, values the number of functions */
  files: Record<string, number>
  /** Pairs of relative paths; each pair is one import */
  imports?: Array<[string, string]>
}
```

Ids follow the parser: `file:<absolute path>`, `function:<absolute path>:fn0`. Functions get no `parentId`, as in existing imports.

- [ ] **Step 1: Write the failing tests**

```ts
// ivm-converter.test.ts: build a graph from a file with a class with one method, and a function
expect(byId(classId).parentId).toBe(fileId)
expect(byId(functionId).parentId).toBe(fileId)
expect(byId(methodId).parentId).toBe(classId)

// blockLayoutUtils.test.ts: 'finds the file by path when there is no parentId'
const graph = createRepoGraph({ files: { 'src/a.ts': 2, 'src/b.ts': 1 } })
const { fileBlocks, orphans } = buildFileBlockHierarchy(graph.nodes)
expect(fileBlocks.get('file:/repo/src/a.ts')).toHaveLength(2)
expect(orphans).toEqual([])
```

- [ ] **Step 2: Run them, expect FAIL** (`parentId` undefined; 0 children)

`npm test -w @diagram-builder/parser -- ivm-converter` and `npm test -w @diagram-builder/ui -- blockLayoutUtils`

- [ ] **Step 3: Parser.** In step 2.5 also use `exports` edges whose source is a file node, without replacing a parent from a `contains` edge
- [ ] **Step 4: Layout.** When the `parentId` chain reaches no file, use the file node with the same `metadata.path`. This repairs imports made before the parser change
- [ ] **Step 5: Run both packages' tests, expect PASS.** The parser change also affects the File tier and the exporters: a failing expectation there is updated only when the new parent is the right one
- [ ] **Step 6: Look at a real import** of `packages/parser/src`: functions stand on their files' plots, and no shared plot is left
- [ ] **Step 7: Commit** `fix: put classes and functions on the plot of their file (13-17)`

---

### Task 2: Same repository, same city (Story 13-6)

**Files:**
- Create: `engines/layoutKeys.ts` with its test
- Modify: `engines/radialCityLayout.ts`, `engines/blockLayoutUtils.ts`, `engines/entryPlots.ts`
- Test: `engines/radialCityLayout.determinism.test.ts` (new), `tests/e2e/same-city.spec.ts` (new)

**Interfaces:**
- Consumes: `createRepoGraph`
- Produces:

```ts
/** Path below the root, with '/' separators; the path itself when it is not below the root */
export function relativePath(path: string, rootPath: string): string
/** Folder of a relative path; '.' for the top folder */
export function folderOf(relative: string): string
/** Number of folders in a relative path */
export function depthOf(relative: string): number
/** Order by character code: the same in every browser and language */
export function compareKeys(a: string, b: string): number
/** The nodes sorted by relative path, then by id without the root */
export function sortNodesForLayout(nodes: IVMNode[], rootPath: string): IVMNode[]
```

- [ ] **Step 1: Write the failing tests**

```ts
// layoutKeys.test.ts
expect(relativePath('/tmp/x1/src/a.ts', '/tmp/x1')).toBe('src/a.ts')
expect(relativePath('/tmp/x10/a.ts', '/tmp/x1')).toBe('/tmp/x10/a.ts')
expect(folderOf('a.ts')).toBe('.')
expect(['b', 'a', 'B', 'é'].sort(compareKeys)).toEqual(['B', 'a', 'b', 'é'])

// radialCityLayout.determinism.test.ts, on 6 folders of 8 files with imports between them.
// Compare Maps of relative key -> position with toEqual (exact numbers)
it('gives the same positions twice')
it('gives the same positions for shuffled nodes and edges')
it('gives the same positions for the same repository in another folder')
it('keeps the inner ring when a file is added to the top folder') // same ringDepth per district
```

- [ ] **Step 2: Run, expect FAIL** for the last three
- [ ] **Step 3: Implement.** Sort the nodes once, at the start of `layout()`. Use the relative folder as district id and in `hashSeed`. Replace every `localeCompare` in the three modified files with `compareKeys`. Ring depth is `depthOf`: this replaces `properties.depth` (never stored by the API) and the count from the shallowest file, which changes when a top-level file is added. Empty rings are skipped
- [ ] **Step 4: Run the UI tests, expect PASS.** Tests that expect absolute district ids or `properties.depth` rings are changed to the new rule; list them in the story
- [ ] **Step 5: E2E.** Follow `import-camera.spec.ts`: import a fixture twice, from two copies of the folder in `test.info().outputPath()`, in two workspaces. Compare `layoutPositions` by relative key: equal
- [ ] **Step 6: Commit** `feat(ui): the same repository always gives the same city (13-6)`

---

### Task 3: Order files by coupling (Story 13-7)

**Files:**
- Create: `engines/couplingOrder.ts` with its test

**Interfaces:**
- Consumes: `compareKeys`, `relativePath`
- Produces:

```ts
/** For each file key, the files it is coupled to: imports + calls, both directions summed */
export type Coupling = Map<string, Map<string, number>>
export function buildCoupling(graph: IVMGraph): Coupling
/** The keys in an order that keeps coupled files close. Same result for any input order. */
export function orderByCoupling(keys: string[], coupling: Coupling): string[]
```

- [ ] **Step 1: Write the failing tests**

```ts
it('counts imports and calls, in both directions') // a imports b, b's function calls a's: 2
it('reads the counts of a combined edge') // properties.breakdown { imports: 1, calls: 3 }: 4
it('ignores edges inside one file and other edge types')
it('returns path order when nothing is coupled')
it('gives the same order for shuffled keys')

it('brings coupled files together', () => {
  // 24 files; file i imports file i + 12
  const distance = (order: string[]) =>
    keys.slice(0, 12).reduce((sum, key, i) => sum + Math.abs(order.indexOf(key) - order.indexOf(keys[i + 12] ?? '')), 0)
  expect(distance(orderByCoupling(keys, coupling))).toBeLessThanOrEqual(0.8 * distance(keys))
})
it('orders 2,000 files in one folder in under a second')
```

- [ ] **Step 2: Run, expect FAIL** (module missing)
- [ ] **Step 3: Implement.** Combined edges matter: the Symbol tier merges all edges between two nodes into one with a `breakdown`. A function belongs to the file with the same path. For the order: start with path order, then swap any two files when that shortens the total of weight x distance in the order, until a pass changes nothing, at most 10 passes. Recount only the links of the two files; recounting everything took 4 seconds for 51 files. Above 300 files, compare each file only with the 50 after it
- [ ] **Step 4: Run, expect PASS**
- [ ] **Step 5: Commit** `feat(ui): order the files of a folder by coupling (13-7)`

---

### Task 4: Rows of plots that never overlap (Story 13-7)

**Files:**
- Create: `engines/districtPlacement.ts` with its test
- Modify: `engines/radialCityLayout.ts`, `engines/entryPlots.ts`, `layout/types.ts`, `layout/index.ts`, `components/FilePlots.tsx`, `components/FileBlock.tsx`
- Delete: `engines/proximityRefinement.ts`; `positionBlocksInArc`, `createCompoundBlock`, `isMerged`, `isCompound`, with their tests

**Interfaces:**
- Consumes: `orderByCoupling`, `Coupling`
- Produces:

```ts
export interface PlotInput { key: string; district: string; depth: number; size: number }
export interface PlacedPlot { x: number; z: number; size: number; district: string }
export interface DistrictArea { arcStart: number; arcEnd: number; innerRadius: number; outerRadius: number }
export interface CityPlan { plots: Map<string, PlacedPlot>; districts: Map<string, DistrictArea> }
export function planCity(files: PlotInput[], coupling: Coupling): CityPlan
export function plotsOverlap(a: PlacedPlot, b: PlacedPlot): boolean
```

The rules `planCity` follows, with the values from the prototype:

```text
cell(plot)   = (size + 1) * sqrt(2)          a square of any direction fits in its cell
ring width   = max(20, largest cell on the ring)
column       = the next files in coupling order, from the inside out, while their cells fit the ring width
length       = sum of the widest cell of each column
spare room   = max(length * 1.25, length + 5 * sqrt(2))
inner radius = max(outer edge of the ring before it, sum of lengths / (2 pi - 0.05 * folders))
arc          = in proportion to the length with spare room, 0.05 radians between folders
first ring   = starts at max(10, edge of the top-folder plots + 6)
positions    = rounded to 2 decimals, so stored and computed cities are equal in every browser
```

- [ ] **Step 1: Write the failing tests**

```ts
// Repositories: 200 files in 12 folders; one folder of 100; sizes 4 to 20; one file; no files
it.each(repositories)('no two plots overlap: %s')
it.each(repositories)('every plot stands on the ground of its folder: %s')
it('gives each file of a small folder its own plot')
it('leaves at least a quarter of a folder arc free') // sum of column widths <= 0.8 * arc length
it('plans 5,000 files in under a second')
// radialCityLayout.test.ts
it('scales the distances with density, not the plots') // density 2: x and z doubled, sizes equal
```

- [ ] **Step 2: Run, expect FAIL**
- [ ] **Step 3: Implement `planCity`,** then use it in `RadialCityLayoutEngine`. Density becomes a factor on positions and radii after planning. External zones stay as they are, outside the last ring, sorted by label and then id
- [ ] **Step 4: Remove** the refinement and the merged plots. `git grep -n "isMerged\|isCompound\|refineDistrictProximity\|positionBlocksInArc"` returns nothing
- [ ] **Step 5: Run the UI tests, expect PASS,** with the Task 2 determinism tests unchanged. The conformance suite (13-5) must pass without edits
- [ ] **Step 6: Compare on a real import** of `packages/ui/src`, before and after: overlaps, radius, and a screenshot from above. Put them in the story. If the city looks too empty, stop and report; do not tune the numbers silently
- [ ] **Step 7: Commit** `feat(ui): place files in rows without overlap (13-7)`

---

### Task 5: Build a city from an earlier one (Story 13-8)

**Files:**
- Create: `placementMemory.ts` with its test
- Modify: `engines/radialCityLayout.ts` (config field `memory?: Placement`)

**Interfaces:**
- Consumes: `planCity`, `plotsOverlap`, `CityPlan`, `PlotInput`, `Coupling`
- Produces:

```ts
export const PLACEMENT_VERSION = 1
export interface Placement {
  version: number
  /** [relative path, x, z, size] */
  plots: Array<[string, number, number, number]>
  /** [folder, arcStart, arcEnd, innerRadius, outerRadius] */
  districts: Array<[string, number, number, number, number]>
}
export function toPlacement(plan: CityPlan): Placement
/** Null for anything that is not a valid placement of this version */
export function parsePlacement(value: unknown): Placement | null
/** The remembered city with the changes in it, or null when it has to be planned again */
export function planFromMemory(files: PlotInput[], coupling: Coupling, memory: Placement): CityPlan | null
```

Rules of `planFromMemory`, in this order:

1. Null when fewer than half of the files, or fewer than half of the remembered plots, are in both.
2. A known file in the same folder keeps its place. A removed file leaves a gap.
3. A known file whose plot grew and now overlaps is treated as new.
4. New folders get a new ring outside the last one, planned with `planCity`.
5. A new file goes to the free spot on its folder's ground nearest to the files it is coupled to; with no coupling, nearest to the middle of the ring. Try radii 1 unit apart, and points 1 unit apart along each.
6. Null when a file finds no free spot.

- [ ] **Step 1: Write the failing tests** (200 files in 12 folders)

```ts
it('gives back the same city when nothing changed')
it('moves no other file when one is added') // for each of the 12 folders
it('moves at most 10% of the files over 20 imports that each add one') // each uses the city before it
it('leaves a gap when a file is removed')
it('treats a file that moved to another folder as new')
it('moves only the file that grew')
it('puts a new folder outside the city')
it('gives the same result for shuffled files')
it('never overlaps plots, with 10% and 30% new files')
it('plans again when 60% of the files are new')
it.each([null, 'x', {}, { version: 0 }, { version: 1, plots: [['a', NaN, 0, 4]], districts: [] }])(
  'parsePlacement rejects %j'
)
it('adds 250 files to a city of 5,000 in under a second')
```

- [ ] **Step 2: Run, expect FAIL**
- [ ] **Step 3: Implement.** For the last test, find neighbours through a grid of 20 x 20 cells instead of comparing all plots. The layout calls `planFromMemory` when `memory` is given, and `planCity` otherwise or on null. Return the plan in the layout metadata as `plan`
- [ ] **Step 4: Run, expect PASS**
- [ ] **Step 5: Commit** `feat(ui): keep files in place when a repository changes (13-8)`

---

### Task 6: Store placements on the server (Story 13-8)

**Files:**
- Create: `packages/api/src/services/placement-service.ts`, `placement-service.test.ts`, `placement-service.integration.test.ts`
- Modify: `packages/api/src/routes/graph.ts` with its test, `packages/api/src/index.ts`, `database/init-db.ts`, `services/workspace-service.ts` (`deleteWorkspace`)

**Interfaces:**
- Produces:

```ts
/** `own`: saved for this repository. `previous`: newest of an earlier import of the same source. */
export interface PlacementResponse { own: unknown | null; previous: unknown | null }
export async function getPlacement(repositoryId: string): Promise<PlacementResponse>
/** Keeps the first one saved. Returns the stored placement. */
export async function savePlacement(repositoryId: string, placement: unknown): Promise<unknown>
```

- `GET /api/graph/:repoId/placement` returns 200 with `PlacementResponse`
- `PUT /api/graph/:repoId/placement` returns 200 with `{ own }`: the stored one, which may be someone else's

Stored as `(:Placement {repositoryId, workspaceId, source, branch, createdAt, data})`, `data` as JSON text. It is not linked to the repository, so it survives when someone deletes the old import before the new one.

- [ ] **Step 1: Write the failing tests**

```ts
// graph.test.ts
it('GET and PUT answer 401 without a token, and 403 for someone who is not a member')
it('PUT answers 400 for a body that is not a placement')
it('PUT accepts 900 KB and answers 413 above 1 MB')
// placement-service.integration.test.ts (NEO4J_INTEGRATION=1)
it('returns nulls for a first import')
it('returns the newest placement of the same workspace, source and branch as previous')
it('does not return one of another workspace or branch')
it('keeps the first placement when two are saved')
it('still has it after the old codebase is deleted')
it('keeps the newest 5 per source')
it('is gone when the workspace is deleted')
it('stores nothing for a repository without a codebase') // the sample repositories
```

- [ ] **Step 2: Run, expect FAIL**
- [ ] **Step 3: Implement.** Workspace, source and branch come from the codebase that is `PARSED_INTO` the repository, never from the request. Zod checks the shape: `version` a number, tuples as in `Placement`, finite numbers, at most 20,000 plots. `express.json({ limit: '1mb' })` for this path goes before the general parser in `index.ts`, whose limit is 100 KB. Save with `MERGE` on `repositoryId` and `ON CREATE SET`. Add a uniqueness constraint on `Placement.repositoryId` to `init-db.ts`, which runs at every start
- [ ] **Step 4: Run, with a throwaway Neo4j for the integration tests, expect PASS**
- [ ] **Step 5: Commit** `feat(api): store the placement of an imported repository (13-8)`

---

### Task 7: Load and save the placement (Story 13-8)

**Files:**
- Create: `layouts/city/useSavePlacement.ts` with its test (below `features/canvas/`)
- Modify: `shared/api/endpoints.ts`, `pages/WorkspacePage.tsx`, `features/canvas/store.ts`, `layouts/city/useCityLayout.ts`, `layouts/city/CityView.tsx`
- Test: the co-located tests; `tests/e2e/stable-city.spec.ts` (new)

**Interfaces:**
- Consumes: `Placement`, `parsePlacement`, `toPlacement`, both routes
- Produces:

```ts
// store
placement: { repositoryId: string; memory: Placement | null; isOwn: boolean } | null
setParseResult: (result: ParseResult, placement?: CanvasState['placement']) => void
// endpoints.ts
graph.getPlacement(repoId: string): Promise<{ own: unknown; previous: unknown }>
graph.savePlacement(repoId: string, placement: Placement): Promise<{ own: unknown }>
```

- [ ] **Step 1: Write the failing tests**

```ts
it('uses the own placement, else the previous one, else none')
it('draws a fresh city when loading the placement fails') // 404 of an older API, network error, damaged data
it('sets the graph and the placement together, so the city is laid out once')
it('saves once after the first layout, and not when it has its own')
it('uses the stored placement when someone else saved first')
it('does not save above 900 KB') // logs a warning
it('forgets the placement when another codebase is opened')
```

- [ ] **Step 2: Run, expect FAIL**
- [ ] **Step 3: Implement.** Load both with one `Promise.all`; a failed placement counts as none. `useCityLayout` passes `memory` to the engine and adds it to the key of its layout cache. `useSavePlacement` is called in `CityView` only, because several components use `useCityLayout`
- [ ] **Step 4: E2E.** Copy a fixture to `test.info().outputPath()`, import it, add one file, import it again in the same workspace: every old file has the same position. Open the second import in a second browser context: same positions
- [ ] **Step 5: Run the UI tests and all Chromium tests, expect PASS**
- [ ] **Step 6: Commit** `feat(ui): keep the city in place across imports (13-8)`

---

### Task 8: Finish the phase

- [ ] Type-check, lint, format, all unit tests, the integration tests with a throwaway Neo4j, build, all Chromium tests
- [ ] Repeat the measurements of findings 2, 3 and 5 on the three packages; put before and after in story 13-8
- [ ] `docs/architecture.md`: the layout rules, the placement routes and the `Placement` node
- [ ] Stories and `sprint-status.yaml`: 13-17, 13-6, 13-7 and 13-8 to `review`; note in the design spec that placement is stored on the server

## What it needs outside the code

- **Order:** none. A new UI with an old API gets 404 and draws a fresh city; an old UI ignores the new routes.
- **Database:** the constraint is added when the API starts. No data is migrated.
- **Proxies:** `PUT` bodies can be up to 900 KB. `docker/ui/nginx.conf` sets no limit, so nginx's default of 1 MB applies; the production Helm values allow 50 MB. Neither has to change.
- **Environment variables, secrets:** none.
- **Existing imports:** work without a new import (Task 1, step 4), but are rearranged once.
- **Undo:** reverting the code is enough; unused `Placement` nodes do no harm.
