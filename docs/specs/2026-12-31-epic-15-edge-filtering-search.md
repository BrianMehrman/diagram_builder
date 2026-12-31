# Epic 15: Edge Filtering and Search

> **Status:** Done (PR #25). D1 and D2 are decided; D3 to D8 are built as recommended (section 8)
> **Date:** 2026-12-31
> **Follows:** Epic 14 (`docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`), which left this out: "Does not add edge filtering or search — future epic"

---

## 1. Problem

In a large repository the city has more calls and imports than a person can read. Epic 14 made the calls of one selected method or class stand out. Two questions are still hard to answer:

1. **Show me less.** "Only the calls." "Not the tests." "Only what touches `packages/api`." "Only who uses this, not what it uses."
2. **Find this one.** "Does the parser call the logger?" "Who imports `store.ts`?"

### How many connections there are

Measured on 2026-12-31 by running the current parser on the `packages/` folder of this repository (4,287 nodes in the Symbol tier, the tier the city is drawn from). Edges with the same id were counted once, as the database stores them.

| Edges of a type the city can draw | All | Imports | Calls | Inheritance |
| --- | --- | --- | --- | --- |
| All | 5,130 | 2,503 | 2,579 | 48 |
| With a test file at one end | 2,571 | 1,503 | 1,068 | 0 |
| Between two folders, no external library | 1,658 | 755 | 894 | 9 |
| The same, without test files | 998 | 432 | 557 | 9 |

- Half of all connections touch a test file.
- 1,118 of the 2,503 imports go to external libraries.
- `packages/ui/src/features/canvas/store.ts` alone has 66 incoming edges and 9 outgoing ones. `runQuery` has 37 callers.
- 143 of 3,025 method-level calls (about 5%) are uncertain (matched by name only).

---

## 2. What exists today

All paths are below `packages/ui/src/features/` unless they start with `packages/`.

### Edges in imported data

- The parser makes six edge types: `imports`, `extends`, `implements`, `calls`, `exports`, `contains` (`packages/parser/src/graph/dependency-graph.ts`, `graph-builder.ts`). The type list in `packages/core/src/ivm/types.ts` is longer (`uses`, `depends_on`, `type_of`, …); the parser makes none of the others.
- **`composes` does not exist.** It is not in the core type list and the parser never makes it, but the legend has a row for it.
- A call starts at a method, a top-level function or a file. It ends at a function, class or method. Its `metadata.properties` has `callee`, `argumentCount`, `line` and `uncertain`. An import has `importedSymbols`.
- **`uncertain` reaches the UI.** `resolveCall` sets it (`packages/parser/src/graph/call-resolver.ts`), `storeGraph` stores the edge metadata as JSON text (`packages/api/src/services/graph-storage.ts`), and `edgeProperties` reads it back (`packages/api/src/services/graph-service.ts`). `components/CallRelationships.tsx` shows it as a `?`.
- One edge per source, target and type: the edge id is made of the three.
- The API does not return `contains` edges. The parent of a node is in `parentId`.

### The drawn edges are aggregated

- The city is laid out and drawn from the Symbol tier (`canvas/layouts/city/useCityLayout.ts`). Its edges are made by `packages/parser/src/ivm/tier-materializer.ts`: **one edge per ordered pair** of classes, functions, files and so on, with the most common type and the counts in `metadata.properties.breakdown`.
- `uncertain` is **not** on an aggregated edge. It must be read from the full graph (`parseResult.graph`).

### What decides if an edge is drawn

Both skins use the same hooks. A skin decides only how an edge looks.

| Step | Where | Rule |
| --- | --- | --- |
| 1 | `canvas/layouts/city/useCityFiltering.ts` (`visibleEdges`) | Types `imports`, `depends_on`, `calls`, `extends`, `implements`; both ends have a place; edges inside one folder are left out, except those of the selected node |
| 2a | `canvas/layouts/city/useOverheadEdges.ts` | `calls`, when `edgeTierVisibility.crossDistrict` is on. **All** edges of the selected node, of any type, also when the switch is off |
| 2b | `canvas/layouts/city/useUndergroundEdges.ts` | Imports and inheritance, when `undergroundVisible` is on; external libraries with `externalPipesVisible`. With a selection: only its edges, also when the layer is off |
| 3 | `isEdgeVisibleForLod` in `canvas/views/wireUtils.ts` | Overhead only. LOD 1: none. From LOD 2: edges of the selected node. From LOD 4: also those with an end within 60 units of the camera |
| 4 | `highlightOf` in `useOverheadEdges` | The calls of a selected method or class are cyan, the other overhead edges are dimmed (14-6) |

Two results matter for this epic:

- **Without a selection, no call is drawn below LOD 4.** From far away, a filter on calls changes nothing. See story 15-6.
- **Underground edges have no distance rule.** With the layer on, all of them are drawn.

### Controls and state

- `canvas/components/EdgeTierControls.tsx` ("Edges" in the Tools panel) has two checkboxes, "Cross-District" and "Inheritance". The first says "Show import edges between districts", but it switches **calls**. There is no switch for imports alone.
- `canvas/components/LayerToggle.tsx` has Above Ground, Underground, External Deps, the legend of the overhead edges and the visibility legend.
- `canvas/store.ts` has exactly 500 lines, the project limit. New state goes in a store of its own, as `canvas/interior/membraneStore.ts` does.
- `canvas/edgeIndex.ts` (`getEdgeIndex`, `getNodeEdges`) and `canvas/hooks/useEdgeIndex.ts` give the edges of a node in the full graph.

### Search

- ⌘K opens `navigation/SearchBarModal.tsx`; a second box, `navigation/SearchBar.tsx`, is always on screen. Both use `navigation/fuzzySearch.ts` (Fuse.js) on the **nodes** only: label, id, type, path. At most 10 results.
- A result calls `handleSearchNodeSelect` in `packages/ui/src/pages/WorkspacePage.tsx`, which calls `flyToNode` (`navigation/useCameraFlight.ts`). The node is selected on arrival.
- The call lists in the detail panel show the first 5 entries and "…N more", which cannot be opened.

### URL, viewpoints, keys

- `packages/ui/src/shared/hooks/useCanvasUrlSync.ts` keeps `layout`, `skin`, camera and target in the URL. No layer or edge setting is in it.
- ⌘⇧S copies a link made by `generateViewpointLink` in `packages/ui/src/shared/hooks/useGlobalKeyboardShortcuts.ts`.
- Viewpoints live in memory in the UI (`viewpoints/store.ts`) and travel in links (`viewpoints/shareLink.ts`). Their `filters` have `lodLevel`, `nodeTypes` and `edgeTypes`; only `lodLevel` is ever applied.
- Keys taken: ⌘K, Esc, Home, C, X, U, S, ⌘⇧S, `?`. In fly mode also W, A, S, D, R, F, Q, E and the arrows.

### Limits

- `canvas/skins/skinDrawBudget.test.tsx`: under 150 draw calls for 2,403 nodes without edges, under 300 near interiors, under 600 in x-ray.
- The architect draws **three objects per overhead edge** (wire, arrow, ground shadow; `CitySky.tsx`). The gardener draws one batch per type and state. Pipes and roots are one batch per type.

---

## 3. Goals

1. Hide or show calls, imports and inheritance, each with one switch.
2. For a selected node: only what it uses, or only what uses it.
3. Keep only the connections that touch a path, and leave out test files.
4. Hide calls that are only a guess.
5. Find a connection by its two ends, go to it, and see it stand out.
6. Always see that a filter is on, and clear it with one click.
7. Share a filtered view with a link.
8. The same result in both skins.

## 4. Non-goals

- No change to the parser, the API, the database or the layout. **A filter never moves a building.**
- No filter on nodes. Buildings and plants stay where they are, and they stay visible.
- No filter in Basic 3D. It is a frozen debug view (13-4).
- No filter for the dimming of buildings (`useFocusedConnections`), the radial map or the detail panel: they show facts about the selected node. See decision D6.
- No path search ("how does A reach B in several steps") and no clicking on a wire.
- No saved or named filters. A viewpoint does that.
- No new keyboard shortcut.

---

## 5. Design

### 5.1 One filter, one rule

New file `canvas/edgeFilter.ts`, pure, no React:

```typescript
export type EdgeKind = 'calls' | 'imports' | 'inheritance'

export interface EdgeFilter {
  kinds: Record<EdgeKind, boolean>   // 15-1: true = shown
  direction: 'both' | 'out' | 'in'   // 15-3
  path: string                       // 15-4: '' = everywhere
  hideTests: boolean                 // 15-4
  hideUncertain: boolean             // 15-5
}
```

- `edgeKind(type)`: `calls` → calls; `imports`, `depends_on` → imports; `extends`, `implements`, `inherits` → inheritance.
- `passesEdgeFilter(edge, filter, context)`: true when **every** part passes (AND).
- Each story adds its own field. The default of every field changes nothing.

State: a new Zustand store, `canvas/edgeFilterStore.ts` (`useEdgeFilterStore`). `edgeTierVisibility` and its action **move out of** `store.ts`, so that one thing has one switch. That also gives `store.ts` some room.

### 5.2 Where it is applied

A new hook, `canvas/hooks/useEdgeFilter.ts`, returns the test for one edge. `useOverheadEdges` and `useUndergroundEdges` apply it to `visibleEdges`. Both skins already read these two hooks, so both get the same answer.

It is not applied inside `useCityFiltering`: the buildings use that hook too, and would draw again on each key typed in the path field. It is never applied to the graph given to the layout: imports decide which files stand together, so the city would move.

Which edges the city can draw at all is one pure rule, `cityEdges` (`canvas/layouts/city/cityEdges.ts`): no edge inside one district, except those of the focused node. The scene and the panel both use it.

### 5.3 Order of the rules

From strongest to weakest:

1. **Layers.** With Above Ground off, nothing overhead is drawn. Underground and External Deps work as today.
2. **The chosen connection** (15-9) passes the filter, always.
3. **The filter.** What it hides is not drawn, **also for the selected node**. This is a change: today a selected node shows its calls when the switch is off (decision D1).
4. **The selection.** Its edges are drawn from LOD 2, inside one folder too.
5. **The distance**, with one exception for a narrow filter (15-6).
6. **The look.** Highlight and dimming apply to what is left. If no drawn edge is highlighted, nothing is dimmed.

The numbers of the chip and the checkboxes leave the direction out. The chip therefore says it in words ("Uses only", "Used by only"): beside the numbers when the rest of the filter hides something, else alone.

### 5.4 Test files

`isTestPath(path)` looks at the path relative to the repository: `.test.` or `.spec.` before the extension, a folder named `__tests__`, `test` or `tests`, `test_*.py`, `*_test.py`, `*_test.go`. An edge is a test edge when either end is in such a file. There is no such function in the UI today.

### 5.5 Uncertain calls

An aggregated call edge stays when **at least one** of its calls is certain. The set of certain pairs is made once per full graph (a `WeakMap` cache, as in `edgeIndex.ts`). A method is mapped to its class with `resolveFocusNodeId` (`canvas/hooks/useFocusNodeId.ts`).

### 5.6 Search for connections

In the ⌘K window. A query with `->` (or `→`) searches connections, any other query searches nodes as today.

| Query | Finds |
| --- | --- |
| `runQuery ->` | What `runQuery` uses |
| `-> store.ts` | Who uses anything in `store.ts` |
| `parser -> logger` | Connections from the parser to the logger |

- The text of a side matches a label or a relative path: part of it, upper or lower case. No fuzzy match: a fuzzy match on two sides gives too many wrong pairs.
- It reads the **full graph**, so it finds methods. The filter does not limit it.
- Choosing a result selects the source, flies to it, and marks this one connection (15-9).

### 5.7 The chosen connection

`chosen` in `useEdgeFilterStore` holds the source, target and edge id. The search selects the source and sets `chosen` at the same time, before the flight. Any change of the selection (Escape, a click, another codebase) ends it, and so does leaving the city (Basic 3D). It is matched to the drawn edge by the pair of Symbol-tier nodes or by the id, as `callHighlight` does. It is drawn cyan, the others dimmed. It works for imports too, because the edges of the selected node are already drawn overhead, whatever their type.

### 5.8 Sharing

One module, `canvas/edgeFilterParams.ts`, writes the filter to URL parameters and reads it back with checks. A parameter is written only when it is not the default, so today's links do not change.

| Parameter | Example |
| --- | --- |
| `hide` | `imports,inheritance,tests,uncertain` |
| `dir` | `out` or `in` |
| `touch` | `packages/api` |

`useCanvasUrlSync` and `generateViewpointLink` both use it. A viewpoint keeps the filter in a new optional field, `filters.edges`. The filter is not remembered in the browser (decision D5).

### 5.9 Performance

- The filter runs over the edges of the Symbol tier when it changes, not when the camera moves. Paths are looked up in a map that is made once per graph.
- The limit of 15-6 counts the passing calls that `cityEdges` leaves with nothing selected, on the Symbol tier. So a selection does not switch it, and calls inside one folder do not use it up. It needs the districts, which the panel takes from the cached layout (`getSharedLayout`), without the effects of `useCityLayout`.
- The path field waits 150 ms after the last key (`useDebounce`, `packages/ui/src/shared/hooks/useDebounce.ts`).
- A filter only removes edges, so it can only lower the draw calls. The one exception is 15-6, with a limit of 100 calls: at most 300 objects in the architect skin.

---

## 6. Sub-epics and stories

**15-A: Filter.** Which connections are drawn.
**15-B: Search.** Find one connection.
**15-C: Share.** Send the view to somebody else.

| Story | Sub-epic | Title | Priority | Depends on |
| --- | --- | --- | --- | --- |
| 15-1 | 15-A | One edge filter for calls, imports and inheritance | CRITICAL | none |
| 15-2 | 15-A | See and clear the filter | HIGH | 15-1 |
| 15-3 | 15-A | Direction of the selected node's connections | HIGH | 15-1 |
| 15-4 | 15-A | Filter by path, and hide test files | HIGH | 15-1 |
| 15-5 | 15-A | Hide uncertain calls | LOW | 15-1 |
| 15-6 | 15-A | A narrow filter shows its calls from far away | MEDIUM | 15-2, 15-4 |
| 15-7 | 15-B | Open and search the call lists in the detail panel | HIGH | none |
| 15-8 | 15-B | Search for a connection in ⌘K | HIGH | none |
| 15-9 | 15-B | The chosen connection stands out | MEDIUM | 15-1, 15-8 |
| 15-10 | 15-C | The filter in links and viewpoints | MEDIUM | 15-1, 15-3, 15-4, 15-5 |

```
15-1 → 15-2 ─┐
     → 15-4 ─┴→ 15-6
     → 15-3
     → 15-5
15-7
15-8 → 15-9   (15-9 also needs 15-1)
15-1, 15-3, 15-4, 15-5 → 15-10
```

**Suggested order:** 15-1, 15-2, 15-4, 15-3, 15-7, 15-8, 15-9, 15-6, 15-5, 15-10.

15-7 and 15-8 can start at any time. 15-3, 15-4 and 15-5 change the same three files (`edgeFilter.ts`, `edgeFilterStore.ts`, `EdgeTierControls.tsx`), so do them one after another. If the epic must be shorter, leave out 15-5 first, then 15-6.

---

## 7. Testing

- The rule, the test for test files, the search and the URL codec are pure functions: `.test.ts`, no browser.
- The hooks are tested with `renderHook` and the store, as in `useOverheadEdges.test.ts`.
- What is drawn is tested in the real scene without a graphics card (`canvas/skins/conformanceHarness.tsx`), once for each skin with `describe.each(Object.values(skins))`.
- No new browser test. CI runs none.

---

## 8. Decisions for the owner

D1 and D2 were decided on 2026-12-31, as recommended. D3 to D8 are built as recommended, because the owner started the epic without changing them; each can still be changed in review.

| # | Question | Recommendation | Affects |
| --- | --- | --- | --- |
| D1 | A switched-off kind: hidden for the selected node too? Today the selection wins | **Decided: yes, the filter wins.** Otherwise the filter does not help at a node with 66 connections, where it is needed most. 15-2 always says that a filter is on | 15-1 |
| D2 | Replace "Cross-District" and "Inheritance" with Calls, Imports, Inheritance, or add new switches beside them? | **Decided: replace.** "Cross-District" already switches calls, under a wrong description. Two switches for one thing confuse | 15-1 |
| D3 | Path filter: must one end match, or both? | **One end.** "What touches this folder" is the common question. Both ends would hide how a folder is connected | 15-4 |
| D4 | Hide test files from the start? | **No, off by default.** Half of the connections touch tests, but a first view that leaves things out without being asked is hard to trust | 15-4 |
| D5 | Remember the filter in the browser for the next visit? | **No.** Only in the URL. A forgotten filter from last week looks like missing data | 15-10 |
| D6 | Should the dimming of buildings and the radial map follow the filter? | **Not in this epic.** They answer "what is this node connected to". Look at it again after use | none |
| D7 | Draw calls from far away when a path filter leaves at most 100? Today none are drawn below LOD 4 without a selection | **Yes.** Otherwise a path filter on calls shows nothing until the camera is near. 100 calls are about 300 draw calls in the architect skin | 15-6 |
| D8 | Search connections with `->` in the ⌘K window, or in a window of its own? | **In ⌘K**, with a hint in the window. One place to search, no new key | 15-8 |

---

## 9. Found while writing this spec

Not part of the goal. 15-1 and 15-10 fix the first two because they change the same lines.

1. The "Cross-District" description says imports; the switch is for calls (`EdgeTierControls.tsx`). Fixed by 15-1.
2. A viewpoint saved at LOD 5 makes a link that does not open: `ViewpointCreator` saves the level, but `MAX_LOD` in `shareLink.ts` is 4. Checked by running the code: "The filters are not valid." Fixed by 15-10.
3. ⌘⇧S writes `node`, `lod` and `zoom` into the link, but nothing reads them. The selection is lost. Not fixed here.
4. The legend shows "Composes", which no import can have. Not fixed here.
5. A top-level call from a file to a function **of the same file** is never drawn. The pair has one `exports` and one `calls` edge; the first one wins the tie in `getDominantEdgeType` (`tier-materializer.ts`), and `exports` is not a drawn type. 398 pairs in this repository. The API query has no `ORDER BY`, so the winner is not certain in real data. It is a small fix in the parser package, with its own test and its own story.
6. The imports of a selected file are drawn twice, as wires overhead and as pipes underground. The filter hides both or none.
