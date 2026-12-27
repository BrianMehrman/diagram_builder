# Deterministic Layout (Phase 13-B) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The same repository always gives the same city, files that use each other stand close together, and a new import moves only what changed.

**Architecture:** The layout works with paths relative to the repository instead of node ids. Plots are ordered by coupling and placed in rows across each ring, with spare room. The placement of an import is stored on the server and is the starting point for the next import of the same source.

**Tech Stack:** TypeScript, React 19, Zustand, Express, Neo4j, Vitest, Playwright. No new libraries.

**Spec:** `docs/specs/2026-07-07-one-world-two-skins-design.md`, "Deterministic semantic placement"
**Stories:** 13-6, 13-7, 13-8 in `docs/epics/epic-13/stories/`, and a new 13-17 (Task 1)

**Status:** the four decisions below were approved on 2026-12-26. All tasks are done, and the plan was reviewed and extended by a second agent (finding 8).

## Decisions (approved 2026-12-26)

1. **Fix the plots first (new story 13-17).** In real imports no building stands on the plot of its own file (finding 1). **Yes, as Task 1.** Without it, 13-7 and 13-8 arrange empty plots.
2. **Replace the refinement instead of extending it (13-7).** It already runs, and it pushes plots on top of each other (finding 3). **The plots are ordered by coupling, in rows.** Cost: the city gets 12-47% wider, and coupled files stand farther apart than today, because today they partly overlap. (After the review the cost is lower: ui gets 10% narrower, parser 23% and api 25% wider, see finding 8.)
3. **Small folders get one plot per file.** Today a folder with 1-3 files is drawn as one shared plot, and a fourth file rebuilds it. **Always one plot per file.**
4. **Store the placement on the server, not in the browser (13-8).** With browser storage, two people can see different cities for the same import. Saved viewpoints, shared links and other people's cameras are plain coordinates, so they would point at the wrong place. **On the server.**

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

8. **The review rebuilt the prototype and changed five of its rules** (2026-12-26, a separate script on ui, parser, api, core and generated repositories). It gave nearly the same sizes (ui 238, parser 155, api 165), and these problems:

   | Problem with the first rules | Measured | Changed rule |
   |---|---|---|
   | 0.05 radians between folders use up the whole circle at 126 folders on one ring | 125 folders: radius 179,805. 126: every arc is negative, 12,456 overlaps | the gaps together take at most a tenth of the circle |
   | A ring is about 20 wide however many files it holds | 5,000 files in 100 folders: radius 14,412, far outside the camera's range (`maxDistance` 5000) | a ring gets wider when it needs to: radius 1,507 |
   | A new file in the top folder had no room | with 1, 2 or 8 top-level files, the first new one (size 8) rearranged the whole city | the center has spare room and is always kept |
   | Spare room was too small for a file of size 8, and its place was not defined | such a file had no room in 6 of 19 folders (api) | room for size 8, in one piece at the end of the arc: 0 of 19 |
   | One full folder rearranged the whole city | story 13-8 AC-2 allows changes in the affected folder only | that folder alone moves outside |

   With all changed rules: no overlaps, and radius ui 193, parser 142, api 149, core 91 (today 215, 115, 119, 56). So the city gets less wide than decision 2 expected, and ui gets smaller.
9. **Density below 1 pushes plots together, today and in this plan.** The slider goes from 0.2 to 5. Today `packages/ui/src` has 1,559 overlapping pairs at 0.2 and 201 at 1 (counted with Task 1 in place). **Solved in 13-7:** below 1 the city now gives up its spare room instead (`cityDensity.ts`), so plots never overlap.

Problems found on the way that this phase does not solve are in "Not in this phase" at the end.

## Changes to the acceptance criteria (applied to the stories)

| Story | Before | Now |
|---|---|---|
| 13-17 | - | New: every class and function stands on the plot of its file, also for existing imports |
| 13-6 AC-1 | sort by `metadata.path`, then `id` | sort by path relative to the repository, by character code |
| 13-6 AC-3 | same input, shuffled input | also: the same repository in another folder |
| 13-7 AC-1 | refinement is a standard stage | the refinement is replaced by ordering; no two plots overlap |
| 13-7 AC-1 | no two plots overlap | at every density (finding 9; AC-7) |
| 13-7 AC-3 | ratio < 0.8 on `medium-ts-repo` | coupling distance at most 0.8 of path order, on a generated repository |
| 13-7 AC-5 | under 2x the old time | 5,000 files in under 1 second |
| 13-8 AC-1, AC-5 | localStorage by `rootPath`, 500 KB, oldest removed | server, by workspace, source and branch; 900 KB; newest 5 kept |
| 13-8 AC-3 | medium fixture | generated repository of 200 files |

## Global Constraints

- Before every push: `npm run type-check`, `npm run lint`, `npm run format:check`, `npm test`
- No `any`, no `!`; `exactOptionalPropertyTypes` needs conditional spreads; files under 500 lines (`radialCityLayout.ts` has 602: Task 4 must bring it under; `store.ts` already has 541: Task 7 adds only the field, and types go into `placementMemory.ts`)
- API errors in RFC 7807 format, through the existing error classes; `authenticate` and `assertRepositoryAccess` on every new route
- New store fields also go into `reset()` and `clearWorkspaceData()`
- Layout code imports nothing from `skins/`; both skins get the same positions
- basic3d is frozen: do not change its layout. It has its own (`radialTree.ts`) and uses nothing this phase deletes
- Integration tests run against a throwaway Neo4j on another port, named in `NEO4J_URI`, never against the one on 7687
- One branch, `feat/epic-13-one-world-two-skins`; commit per task; do not push

## Review Focus

- A folder is renamed or files move to another folder: those files are new, the rest stays (Task 5)
- A file grows until its plot no longer fits: only that file moves (Task 5)
- Stored data is damaged, or from another version: a fresh city, no error (Task 5, Task 7)
- More than 125 folders on one ring, and 5,000 files: no negative arcs, and the camera can still show the whole city (Task 4)
- The city is drawn from the plan, but the coupling never reaches it: every overlap test would still pass (Task 4)
- Loading the placement fails once: nothing is saved, or a fresh city would replace the remembered one for everybody (Task 7)
- Two people open a new import at the same time: both see the same city, the first one saved wins (Task 6)
- A folder with 2,000 files, or a plot of the largest size (20): no freeze, no overlap (Task 3, Task 4)

## File Structure

All paths below `packages/ui/src/features/canvas/layout/` unless stated.

| File | Responsibility |
|---|---|
| `engines/layoutKeys.ts` (new) | Relative paths and ids, folder, depth, ordering |
| `seededRandom.ts` (new) | Repeatable random numbers from a text; story 13-9 needs them |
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
- Story: `docs/epics/epic-13/stories/13-17-buildings-on-file-plots.md`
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

- [x] **Step 1: Write the failing tests**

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

- [x] **Step 2: Run them, expect FAIL** (`parentId` undefined; 0 children)

`npm test -w @diagram-builder/parser -- ivm-converter` and `npm test -w @diagram-builder/ui -- blockLayoutUtils`

- [x] **Step 3: Parser.** In step 2.5 also use `exports` edges whose source is a file node, without replacing a parent from a `contains` edge
- [x] **Step 4: Layout.** When the `parentId` chain reaches no file, use the file node with the same `metadata.path`. This repairs imports made before the parser change
- [x] **Step 5: Run both packages' tests, expect PASS.** The parser change also affects the File tier and the exporters: a failing expectation there is updated only when the new parent is the right one
- [x] **Step 6: Look at a real import** of `packages/parser/src`: functions stand on their files' plots, and no shared plot is left
- [x] **Step 7: Commit** `fix: put classes and functions on the plot of their file (13-17)`

---

### Task 2: Same repository, same city (Story 13-6)

**Files:**
- Create: `engines/layoutKeys.ts` with its test
- Create: `seededRandom.ts` with its test
- Modify: `engines/radialCityLayout.ts`, `engines/blockLayoutUtils.ts`, `engines/entryPlots.ts`, `layout/index.ts`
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
/** A node id without the root folder in it: 'function:/tmp/x1/src/a.ts:fn0' -> 'function:src/a.ts:fn0' */
export function relativeId(id: string, rootPath: string): string
/** The nodes sorted by relative path, then by relativeId */
export function sortNodesForLayout(nodes: IVMNode[], rootPath: string): IVMNode[]
// seededRandom.ts
/** Numbers in [0, 1), the same for the same key. Replaces hashSeed and createSeededRng in Task 4 */
export function seededRandom(key: string): () => number
```

Stories 13-9 to 13-11 grow trees, vines and fireflies from a seed. The seed must be `relativeId`, not the node id: a Git import has a new folder in its ids every time. Edge ids contain two node ids, so use source, type and target in relative form.

- [x] **Step 1: Write the failing tests**

```ts
// layoutKeys.test.ts
expect(relativePath('/tmp/x1/src/a.ts', '/tmp/x1')).toBe('src/a.ts')
expect(relativePath('/tmp/x10/a.ts', '/tmp/x1')).toBe('/tmp/x10/a.ts')
expect(relativePath('src/a.ts', 'src/')).toBe('a.ts') // a root ending in '/', as in the sample graph
expect(relativePath('src/a.ts', '')).toBe('src/a.ts') // the seeded repositories have no rootPath
expect(relativeId('function:/tmp/x1/src/a.ts:fn0', '/tmp/x1')).toBe('function:src/a.ts:fn0')
expect(folderOf('a.ts')).toBe('.')
expect(['b', 'a', 'B', 'é'].sort(compareKeys)).toEqual(['B', 'a', 'b', 'é'])

// seededRandom.test.ts: same key, same numbers; another key, other numbers; all in [0, 1)

// radialCityLayout.determinism.test.ts, on 6 folders of 8 files with imports between them.
// Compare Maps of relative key -> position with toEqual (exact numbers)
it('gives the same positions twice')
it('gives the same positions for shuffled nodes and edges')
it('gives the same positions for the same repository in another folder')
it('keeps the inner ring when a file is added to the top folder') // same ringDepth per district
it('lays out a graph whose rootPath is null') // what the API sends for the seeded repositories
```

- [x] **Step 2: Run, expect FAIL** for the shuffled, other-folder and inner-ring tests, and for the new modules
- [x] **Step 3: Implement.** Sort the nodes once, at the start of `layout()`. Use the relative folder as district id and in `hashSeed`. Replace every `localeCompare` in the three modified files with `compareKeys`. Ring depth is `depthOf`: this replaces `properties.depth` (never stored by the API) and the count from the shallowest file, which changes when a top-level file is added. Empty rings are skipped. A repository with everything below `src/` therefore gets an empty center, where today `src/` itself is the center
- [x] **Step 4: Run the UI tests, expect PASS.** Tests that expect absolute district ids or `properties.depth` rings are changed to the new rule; list them in the story
- [x] **Step 5: E2E.** Follow `import-camera.spec.ts`: import a fixture twice, from two copies of the folder in `test.info().outputPath()`, in two workspaces. Compare `layoutPositions` by relative key: equal
- [x] **Step 6: Commit** `feat(ui): the same repository always gives the same city (13-6)`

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

- [x] **Step 1: Write the failing tests**

```ts
it('counts imports and calls, in both directions') // a imports b, b's function calls a's: 2
it('reads the counts of a combined edge') // properties.breakdown { imports: 1, calls: 3 }: 4
it('reads the breakdown whatever the type of the combined edge') // type 'extends', { extends: 2, calls: 1 }: 1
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

- [x] **Step 2: Run, expect FAIL** (module missing)
- [x] **Step 3: Implement.** Combined edges matter: the Symbol tier merges all edges between two nodes into one with a `breakdown`. A function belongs to the file with the same path. For the order: start with path order, then swap any two files when that shortens the total of weight x distance in the order, until a pass changes nothing, at most 10 passes. Recount only the links of the two files; recounting everything took 4 seconds for 51 files. Above 300 files, compare each file only with the 50 after it
- [x] **Step 4: Run, expect PASS**
- [x] **Step 5: Commit** `feat(ui): order the files of a folder by coupling (13-7)`

---

### Task 4: Rows of plots that never overlap (Story 13-7)

**Files:**
- Create: `engines/districtPlacement.ts` with its test
- Modify: `engines/radialCityLayout.ts`, `engines/entryPlots.ts`, `layout/types.ts`, `layout/index.ts`, `components/FilePlots.tsx`, `components/FileBlock.tsx` (only its own test draws it), `components/atmosphere/smogUtils.ts` (the branch for merged plots)
- Delete: `engines/proximityRefinement.ts`; `positionBlocksInArc`, `createCompoundBlock`, `isMerged`, `isCompound`, with their tests; whatever in `radialLayoutUtils.ts` has no caller left (`positionNodesInArc` stays, for the external zones)
- Test data that names the deleted fields: `hierarchicalUtils.test.ts`, `cityViewTestUtils.ts`, `useCityLayout.test.ts`, `FileBlock.test.tsx`, `smogDistricts.test.ts` (its compound district becomes two plots)

**Already done in Task 2:** merged plots are gone (`createCompoundBlock`, `isMerged`, `isCompound`, the branch in `smogUtils.ts`, and their test data). Every file has its own plot.

**Interfaces:**
- Consumes: `orderByCoupling`, `Coupling`
- Produces:

```ts
export interface PlotInput { key: string; district: string; depth: number; size: number }
export interface PlacedPlot { x: number; z: number; size: number; district: string }
export interface DistrictArea { arcStart: number; arcEnd: number; innerRadius: number; outerRadius: number }
export interface CityPlan { plots: Map<string, PlacedPlot>; districts: Map<string, DistrictArea> }
export function planCity(files: PlotInput[], coupling: Coupling): CityPlan
/** One folder on a ring, taking only the arc it needs. planCity widens the arcs to fill the ring; Task 5 does not */
export function placeFolder(
  files: PlotInput[],
  coupling: Coupling,
  ring: { arcStart: number; innerRadius: number; width: number }
): { plots: Map<string, PlacedPlot>; area: DistrictArea }
export function plotsOverlap(a: PlacedPlot, b: PlacedPlot): boolean
```

The rules `planCity` follows, with the values measured in finding 8:

```text
center       = the top-folder plots (district '.'), in rows as in entryPlots.ts, in coupling order
center ground= a disc of radius max(16, farthest corner of those plots + 12); kept without files too
cell(plot)   = (size + 1) * sqrt(2)          a square of any direction fits in its cell
ring width   = max(20, largest cell on the ring); add 10 until
               inner radius <= edge before the ring + ring width
column       = the next files in coupling order, from the inside out, while their cells fit the ring width
length       = sum of the widest cell of each column
with room    = max(length * 1.25, length + 9 * sqrt(2))      at least room for one plot of size 8
gap          = min(0.05, 0.2 * pi / folders on the ring)     between two folders, in radians
inner radius = max(edge before the ring, sum of 'with room' / (2 pi - gap * folders))
arc          = in proportion to 'with room'; columns start at arcStart, the free part is at the end
first ring   = starts 2 outside the center ground
positions    = rounded to 2 decimals, so stored and computed cities are equal in every browser
```

A node that no file can be found for goes on one extra plot per folder, key `<folder>/__orphans__`, planned like a file but never stored. When its folder has no files it stays at the origin, as today. The ground of `.` is drawn only when it has plots.

- [x] **Step 1: Write the failing tests**

```ts
// Repositories: 200 files in 12 folders; one folder of 100; one of 2,000; 400 folders on one ring;
// sizes 4 to 20; one file; no files
it.each(repositories)('no two plots overlap: %s')
it.each(repositories)('every plot stands on the ground of its folder: %s')
it('gives each file of a small folder its own plot')
it('leaves a fifth of a folder arc free, at its end, and room for a plot of size 8')
it('gives every folder an arc, inside the circle, that no other folder of the ring touches') // 126 and 400 folders
it('plans 5,000 files in 100 folders in under a second, within a radius of 2,500')
// 200 files in 12 folders, file i imports file i + 8 of its folder
it('puts coupled files closer together than without coupling') // mean distance on the ground <= 0.8
// radialCityLayout.test.ts
it('uses the edges of the graph to place the files') // the same graph with and without edges: 0.8 again
it('scales the distances with density, not the plots') // density 2: x and z doubled, sizes equal
it('puts the external zones outside the last ring')
it('gives nodes without a file their own plot in their folder')
```

- [x] **Step 2: Run, expect FAIL**
- [x] **Step 3: Implement `planCity`,** then use it in `RadialCityLayoutEngine`. Density becomes a factor on positions and radii after planning. External zones keep their arcs and their smallest radius, and move to 20 x density outside the last ring's outer edge; today their radius comes from the depth of the files, which no longer says how far the city reaches. Sort them by label and then id. The radius limit of 2,500 comes from `Canvas3D`: the camera sees 10,000 far, and beyond a radius of about 2,600 the first view would need more than `maxDistance` 5000
- [x] **Step 4: Remove** the refinement and the merged plots. `git grep -n "isMerged\|isCompound\|refineDistrictProximity\|positionBlocksInArc\|createSeededRng\|hashSeed" packages` returns nothing
- [x] **Step 5: Run the UI tests, expect PASS,** with the Task 2 determinism tests unchanged. The conformance suite (13-5) must pass without edits
- [x] **Step 6: Compare on a real import** of `packages/ui/src`, before and after: overlaps, radius, and a screenshot from above. Put them in the story. If the city looks too empty, stop and report; do not tune the numbers silently
- [x] **Step 7: Commit** `feat(ui): place files in rows without overlap (13-7)`

---

### Task 5: Build a city from an earlier one (Story 13-8)

**Files:**
- Create: `placementMemory.ts` with its test
- Modify: `engines/radialCityLayout.ts` (config field `memory?: Placement`), `layouts/city/CityBlocks.tsx` and `CityDistricts.tsx` (colors)

**Interfaces:**
- Consumes: `planCity`, `placeFolder`, `plotsOverlap`, `CityPlan`, `PlotInput`, `Coupling`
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
3. A known file whose plot grew and now overlaps, or no longer stands on its folder's ground, is treated as new.
4. (Every new plot keeps the distance `(cellOf(a) + cellOf(b)) / 2` to its neighbors, not only no overlap: `withDensity` relies on it below 1.) A new file goes to the free spot on its folder's ground nearest to the files it is coupled to; with no coupling, nearest to the middle of the ground. Try radii 1 unit apart, and points 1 unit apart along each. New files are placed in path order.
5. When a file finds no free spot, its whole folder is treated as a new folder. Its old ground stays empty. Null when this is the top folder: it cannot leave the center.
6. A new folder takes only the arc it needs ("with room" / inner radius). It goes behind the last folder of the outermost ring when it fits there, else on a new ring outside. So 20 imports that each add a folder make one new ring, not twenty.

- [x] **Step 1: Write the failing tests** (200 files in 12 folders)

```ts
it('gives back the same city when nothing changed')
it('moves no other file when one is added') // for each of the 12 folders and the top folder, size 8
it('moves at most 10% of the files over 20 imports that each add one') // each uses the city before it
it('leaves a gap when a file is removed')
it('treats a file that moved to another folder as new')
it('moves only the file that grew')
it('puts a new folder outside the city')
it('puts folders added by later imports on the same ring') // 20 imports: outer radius grows by one ring
it('moves only the folder that is full') // 60 files of size 8 added to one folder: the other 11 stay
it('gives back the same city after JSON') // toPlacement -> JSON -> parsePlacement; no -0
it('gives the same result for shuffled files')
it('never overlaps plots, with 10% and 30% new files')
it('plans again when 60% of the files are new')
it.each([undefined, null, 'x', {}, { version: 0 }, { version: 1, plots: [['a', NaN, 0, 4]], districts: [] }])(
  'parsePlacement rejects %j'
)
it('adds 250 files to a city of 5,000 in under a second')
// radialCityLayout.test.ts
it('stores the plan without density') // density 2 and density 1 give the same metadata.plan
// CityView.buildings.test.tsx
it('keeps the color of every folder when a folder is added')
```

The color test fails today: `getDistrictColor(id, index)` colors folders by their position in the list, so a new folder early in the alphabet recolors all that follow. Call it without the index: it then uses the folder name, which is relative since Task 2. All colors change once, and two neighbours can now get the same of the 12 colors.

- [x] **Step 2: Run, expect FAIL**
- [x] **Step 3: Implement.** For the last test, find neighbours through a grid of 20 x 20 cells instead of comparing all plots. The layout calls `planFromMemory` when `memory` is given, and `planCity` otherwise or on null. Return the plan in the layout metadata as `plan`, before density is applied
- [x] **Step 4: Run, expect PASS**
- [x] **Step 5: Commit** `feat(ui): keep files in place when a repository changes (13-8)`

---

### Task 6: Store placements on the server (Story 13-8)

**Files:**
- Create: `packages/api/src/services/placement-service.ts`, `placement-service.test.ts`, `placement-service.integration.test.ts`
- Modify: `packages/api/src/routes/graph.ts` with its test, `routes/membership.test.ts` (both routes join its list), `packages/api/src/index.ts`, `middleware/error-handler.ts` with a test, `database/init-db.ts`, `services/workspace-service.ts` (`deleteWorkspace`)

**Interfaces:**
- Produces:

```ts
/** `own`: saved for this repository. `previous`: newest of an earlier import of the same source. */
export interface PlacementResponse { own: unknown | null; previous: unknown | null }
export async function getPlacement(repositoryId: string): Promise<PlacementResponse>
/** Keeps the first one saved of a version; a higher version replaces a lower one. Returns the stored one, or null */
export async function savePlacement(repositoryId: string, placement: { version: number }): Promise<unknown>
```

- `GET /api/graph/:repoId/placement` returns 200 with `PlacementResponse`
- `PUT /api/graph/:repoId/placement` takes the placement itself as its body and returns 200 with `{ own }`: the stored one, which may be someone else's

Stored as `(:Placement {repositoryId, workspaceId, source, branch, importedAt, version, data})`, `data` as JSON text. `importedAt` is that of the codebase, not the time of saving: someone who opens an old import after a new one must not make the old city the model for the next import. It is not linked to the repository, so it survives when someone deletes the old import before the new one.

- [x] **Step 1: Write the failing tests**

```ts
// graph.test.ts
it('GET and PUT answer 401 without a token, and 403 for someone who is not a member')
it('PUT answers 400 for a body that is not a placement')
it('PUT accepts 900 KB, and answers 413 above 1 MB in RFC 7807 format, not 500') // through the real app
// placement-service.integration.test.ts (NEO4J_INTEGRATION=1)
it('returns nulls for a first import')
it('returns the newest placement of the same workspace, source and branch as previous')
it('finds the previous one of an import without a branch') // branch is null for local imports
it('does not return one of another workspace or branch')
it('goes by import date: opening an old import later does not make it the newest')
it('gives an old import no placement of a later one as previous')
it('keeps the first placement when two are saved, also at the same time')
it('replaces one of a lower version, and never one of a higher version')
it('still has it after the old codebase is deleted')
it('keeps the newest 5 per source')
it('is gone when the workspace is deleted')
it('stores nothing for a repository without a codebase') // the sample repositories
```

- [x] **Step 2: Run, expect FAIL**
- [x] **Step 3: Implement.** Workspace, source and branch come from the codebase that is `PARSED_INTO` the repository, never from the request. Zod checks the shape: `version` a number, tuples as in `Placement`, finite numbers, at most 20,000 plots. `express.json({ limit: '1mb' })` for this path goes before the general parser in `index.ts`, whose limit is 100 KB. Save with `MERGE` on `repositoryId`; set the data on create, or when the stored `version` is lower. Without that, the first change of `PLACEMENT_VERSION` would leave every existing import with a placement nobody can read or replace. In Cypher `null = null` is not true, so store and compare `coalesce(branch, '')`; otherwise no local import ever finds its previous city. `errorHandler` answers 500 for everything that is not an `HttpError`, also for the parser's own 413 and 400: use the `status` of errors from the body parser when it is 4xx. Add a uniqueness constraint on `Placement.repositoryId` to `init-db.ts`, which runs at every start
- [x] **Step 4: Run, with a throwaway Neo4j for the integration tests, expect PASS**
- [x] **Step 5: Commit** `feat(api): store the placement of an imported repository (13-8)`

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
/** Null: not loaded, or loading failed. Then nothing is saved */
placement: { repositoryId: string; memory: Placement | null; isOwn: boolean } | null
setParseResult: (result: ParseResult, placement?: CanvasState['placement']) => void
// endpoints.ts
graph.getPlacement(repoId: string): Promise<{ own: unknown; previous: unknown }>
graph.savePlacement(repoId: string, placement: Placement): Promise<{ own: unknown }>
```

- [x] **Step 1: Write the failing tests**

```ts
it('uses the own placement, else the previous one, else none')
it('draws a fresh city when loading the placement fails') // 404 of an older API, network error, damaged data
it('sets the graph and the placement together, so the city is laid out once')
it('saves nothing when loading the placement failed') // or a fresh city replaces the remembered one for all
it('saves once after the first layout, and not when it has its own')
it('saves the city, not basic3d, and the same at every density')
it('uses the stored placement when someone else saved first')
it('does not save above 900 KB') // logs a warning; about 11,000 files
it('keeps the city when saving fails or answers null') // no error for the user
it('leaves the camera of a shared link where it is when a stored placement replaces the first layout')
it('forgets the placement when another codebase is opened')
```

- [x] **Step 2: Run, expect FAIL**
- [x] **Step 3: Implement.** Load both with one `Promise.all`; a failed placement counts as none. `useCityLayout` passes `memory` to the engine and adds it to the key of its layout cache. `useSavePlacement` is called in `CityView` only, because several components use `useCityLayout`. `WorkspacePage.integration.test.tsx` mocks `endpoints`: add `getPlacement` there. In browser tests `mockGraph` answers every `/api/graph/**` request with the graph, also these routes; the page must treat that as "no placement"
- [x] **Step 4: E2E.** Copy a fixture to `test.info().outputPath()`, import it, add one file, import it again in the same workspace: every old file has the same position. Open the second import in a second browser context: same positions
- [x] **Step 5: Run the UI tests and all Chromium tests, expect PASS**
- [x] **Step 6: Commit** `feat(ui): keep the city in place across imports (13-8)`

---

### Task 8: Finish the phase

- [x] Type-check, lint, format, all unit tests, the integration tests with a throwaway Neo4j, build, all Chromium tests
- [x] Repeat the measurements of findings 2, 3 and 5 on the three packages; put before and after in story 13-8
- [x] In a real import of `packages/ui/src`, by hand: search fly-to, minimap click, Home, x-ray, smog, cranes, a selected node's wires and pipes, and basic3d still go to or draw the right place (smog and cranes could not be confirmed by eye, see story 13-8). All read `layoutPositions` or `districts`, so they need no change; this checks it
- [x] Look at the change of level of detail at the new city sizes: its limits are fixed distances (`lodCalculatorUtils.ts`). Report, do not tune
- [x] `docs/architecture.md`: the layout rules, the placement routes and the `Placement` node
- [x] Stories and `sprint-status.yaml`: 13-17, 13-6, 13-7 and 13-8 to `review`; note in the design spec that placement is stored on the server, and in 13-9, 13-10 and 13-11 that seeds come from `relativeId`

## Answers of the owner (2026-12-26)

1. **Density slider:** keep its whole range and make it work without overlap. Done in 13-7.
2. **Interfaces, enums, variables and external libraries:** yes, story 13-19 is created. It comes after 13-8 and is released together with Phase B.
3. **Edges inside a folder (13-18):** a selected node still shows them.

## Not in this phase

Problems found so far that no story covers. All but the last come before Phase C, because there the Gardener skin is built on the same edges and nodes: a root or an interface tree that no real import can show cannot be checked. Suggested order: 13-19, 13-20, 13-18, then 13-9. 13-18, 13-19 and 13-20 are created.

**A. Edges: `implements`, and edges inside a folder (13-18, before 13-10; done 2026-12-26).** Goal: the city draws the edges the design names, and only those. `useCityFiltering` leaves out `implements`, and takes folders from Module groups, which no real import has, so nothing inside a folder is hidden. After Phase B the layout knows the folder of every file: use `districts` instead of the groups. Acceptance: in the conformance suite `implements` moves from `it.fails` to the normal list; on a graph made by the real parser, an edge between two files of one folder is not in `visibleEdges`, and one between two folders is; the same for calls between functions; `edgesByTier` and the group focus of `useCityLayout` are unchanged. Needs 13-19 for `implements` to show in real imports: today four packages of this repository have none, because the parser finds no interface to point at. Decided: a selected node still shows its edges inside the folder. Code: `layouts/city/useCityFiltering.ts`, `skins/skinConformance.test.tsx`.

**B. Interfaces, enums, variables and external libraries in imports (13-19, before 13-9; done 2026-12-26).** Goal: every kind of node in the design's table can appear in a real import. The parser makes only files, classes, functions and methods, and nothing calls `detectExternalImports`. Acceptance: importing a fixture with an exported interface, enum and constant and `import React from 'react'` gives one node of each kind, on the plot of its file, and one library outside the last ring; a class that implements the interface has an `implements` edge to it; adding a second library does not move the first. Watch: external nodes have type `module`, which `useCityFiltering` and `useCityLayout` take for folders; more buildings make plots larger, so raise `PLACEMENT_VERSION`, and release it together with Phase B so that cities are rearranged once, not twice; external libraries are not in a `Placement` yet. Confirmed by the owner: `docs/epics/epic-13/stories/13-19-all-node-kinds-in-imports.md`. Code: `packages/parser/src/graph/graph-builder.ts`, `analysis/externalDetector.ts`, `ivm/node-converter.ts`, `packages/api/src/services/graph-storage.ts`.

**C. Underground pipes that can be seen (13-20, before 13-10; done 2026-12-26).** Goal: with U on, a person sees which files import which. The pipes are dark slate and brown, 0.08 to 0.12 thick, below a dark layer that still covers them at 65% opacity, and below the folder grounds. Roots in 13-10 use the same depth and the same ground, so they would be as hard to see. Acceptance: in a browser test of two coupled files, seen from the first camera position, the pipe has a contrast of at least 3:1 to the ground beside it; imports and inheritance stay distinguishable; with U off the picture is unchanged. Code: `views/pipeUtils.ts`, `components/UndergroundPipe.tsx`, `UNDERGROUND_GROUND_OPACITY` in `views/heightUtils.ts`.

**D. X and U in the keyboard help (add to 13-12, no own story).** Goal: the help lists every key that works. It is wrong today but blocks nothing, and 13-12 adds a key to the same list. Acceptance: a test compares the keys that `useGlobalKeyboardShortcuts` handles with those in the help and fails when one is missing; X and U are listed. Watch: 13-12 plans `S` for the skin, but in fly mode `S` already moves the camera backwards (`FlyControls`), so it needs another key. Code: `shared/components/KeyboardShortcutsModal.tsx`, `shared/hooks/useGlobalKeyboardShortcuts.ts`.

## What it needs outside the code

- **Order:** none. A new UI with an old API gets 404 and draws a fresh city; an old UI ignores the new routes.
- **Database:** the constraint is added when the API starts. No data is migrated.
- **Proxies:** `PUT` bodies can be up to 900 KB. `docker/ui/nginx.conf` sets no limit, so nginx's default of 1 MB applies; the production Helm values allow 50 MB. Neither has to change.
- **Environment variables, secrets:** none.
- **Existing imports:** work without a new import (Task 1, step 4), but are rearranged once.
- **Undo:** reverting the code is enough; unused `Placement` nodes do no harm.
