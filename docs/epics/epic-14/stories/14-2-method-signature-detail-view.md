# Story 14.2: Method Signature Detail View

Status: review

## Story

**ID:** 14-2
**Key:** 14-2-method-signature-detail-view
**Title:** Method Signature Detail View
**Epic:** Epic 14 — Semantic Code Intelligence
**Phase:** 14-A: Class & Method Detail Panel
**Priority:** HIGH

**Depends on:** 14-1 (the API step that delivers `parameters`, `returnType` and the flags; `isConstructorMethod`; the same NodeDetails changes)

**As a** developer who selected a method (by clicking a room in a building or a leaf cluster in a tree),
**I want** the detail panel to show the method signature with its modifiers, parameter count and return type,
**So that** I can understand the method's contract and go to its parent class.

**Spec Reference:** `docs/specs/2026-05-16-epic-14-semantic-code-intelligence.md`

> **Rechecked 2026-12-29 (after Epic 13).** What changed since 2026-05-16:
>
> - The fields this story shows (`parameters`, `returnType`, `isStatic`, `isAsync`, `isGenerator`, `isConstructor`) do **not** reach the UI today — see 14-1. Without 14-1 Task 1 the signature would show only a name and a visibility badge.
> - There is **no `abstract` flag on methods** in the parser (only classes have `isAbstract`). The `abstract` badge is removed.
> - A method is selected by clicking a room (architect) or a leaf cluster (garden); both call `selectNode(methodId)`. Selecting a method makes the *class* the focus of the city (`useFocusNodeId`), but the method stays the selected node, so the panel shows the method.
> - Fly-to: `requestFlyToNode` still works, but `WorkspacePage` no longer holds the logic. `usePendingFlyTo` (`features/navigation/usePendingFlyTo.ts`) runs the flight and clears the request. Flying to a class goes to the outside of the class; flying to a method goes inside its class (`flightPlan.ts`).
> - Colours come from `methodColor()` (`interior/methodLook.ts`), shared by both skins; `METHOD_ROOM_COLORS` was removed in 14-8. The colours are in `visibilityPalette.ts`.
> - `NodeDetails.test.tsx` is in `features/canvas/`.

---

## Context for Implementors

### Data on a method node (what is really there)

```typescript
node.type === 'method'
node.parentId                                   // the class id
node.metadata.label                             // "ClassName.methodName"
node.metadata.properties?.visibility            // 'public' | 'protected' | 'private'  (default 'public')
node.metadata.properties?.isStatic              // boolean   — after 14-1 Task 1
node.metadata.properties?.isAsync               // boolean   — after 14-1 Task 1
node.metadata.properties?.isGenerator           // boolean   — after 14-1 Task 1
node.metadata.properties?.isConstructor         // boolean   — after 14-1 Task 1; true only for 'constructor'
node.metadata.properties?.parameters            // number (a count)  — after 14-1 Task 1
node.metadata.properties?.returnType            // string | undefined — after 14-1 Task 1
node.metadata.loc, node.metadata.complexity     // already there (method's own lines and complexity)
```

Parameter names and types are not in the graph. `returnType` is absent when the source has no annotation.

### Files to modify
- `packages/ui/src/features/canvas/NodeDetails.tsx` — a branch for `selectedNode.type === 'method'`
- `packages/ui/src/features/canvas/NodeDetails.test.tsx`

### Files to create
- `packages/ui/src/features/canvas/components/MethodSignature.tsx`
- `packages/ui/src/features/canvas/components/MethodSignature.test.tsx`

### Navigate to the parent

```typescript
const selectNode = useCanvasStore((s) => s.selectNode)
const requestFlyToNode = useCanvasStore((s) => s.requestFlyToNode)
// selectNode(parent.id); requestFlyToNode(parent.id)
```

No new flight logic: `usePendingFlyTo` does the rest. The parent is found in `nodes` (the full graph) by `selectedNode.parentId`.

---

## Acceptance Criteria

- **AC-1:** A selected method shows a code-style block (`font-mono`, dark card): `[tags] name (N params) → ReturnType`
- **AC-2:** Tags: `async`, `static`, `gen`
- **AC-3:** A visibility badge `pub` / `pro` / `pri`, coloured with `VISIBILITY_HEX` from `visibilityPalette.ts`
- **AC-4:** A constructor (name `constructor` or `__init__`, via `isConstructorMethod`) shows `constructor()` in the constructor colour and no visibility badge
- **AC-5:** `parameters` is 0 or absent → `()`; `parameters > 0` → `(N params)` (`(1 param)` for one). Never `(0 params)`
- **AC-6:** `returnType` present → `→ ReturnType`; absent → nothing (no `→ void`, no `→ undefined`)
- **AC-7:** A "Parent class" row shows the parent's label as a button. Click → `selectNode(parent.id)` and `requestFlyToNode(parent.id)`
- **AC-8:** Parent not in `nodes` → no parent row, no crash
- **AC-9:** For method nodes the raw dump leaves out `visibility`, `isStatic`, `isAsync`, `isGenerator`, `isConstructor`, `parameters`, `returnType`, and the "Visibility" and "Parent" (raw id) rows, because the signature shows them
- **AC-10:** The panel is the same in both skins. A test selects a method and checks the panel; the parent click is checked to call only the two store actions, so the flight is the skin-aware one (`flightPlan.ts` handles garden and city; `skinConformance.test.tsx` already covers the double-click flight in both skins)
- **AC-11:** Fields missing because of an older import show only what is known (no crash, no `undefined` text)
- **AC-12:** Tests next to the source; no `any`; files ≤ 500 lines (`NodeDetails.tsx` is 227 lines now: move the new branch into `MethodSignature` and keep `NodeDetails` a router)

---

## Tasks

Each task starts with the failing test.

### [x] Task 1: MethodSignature (AC: 1–6, 11)
Props: `{ method: IVMNode; parent?: IVMNode; onNavigateToParent?: () => void }`. Tests: public async method with 2 params and `string` return → `pub`, `async`, name, `(2 params)`, `→ string`; 0 params → `()`; no return type → no arrow; constructor → `constructor()`, no badge, constructor colour; `1 param` singular; missing fields → still renders.

### [x] Task 2: Parent link (AC: 7, 8)
Tests: a click calls `selectNode` and `requestFlyToNode` with the parent id; no parent → no row.

### [x] Task 3: Wire into NodeDetails (AC: 9, 10)
Test in `NodeDetails.test.tsx`: select a method → signature shown; raw dump has no signature keys. Then add the branch.

---

## Dev Notes

- Short name: `methodName(node)` from `interior/methodLook.ts` (do not split the label again).
- Use `isConstructorMethod` (added in 14-1) instead of `properties.isConstructor`, which is false for Python `__init__`.

---

## Dev Agent Record

### Completion Notes (2026-12-29)

- Built `MethodSignature` (code-style block: visibility badge, tags, name, `(N params)`, `→ ReturnType`, parent-class button). `NodeDetails` stays a router: it puts the signature right below the "Type" row (where `MethodList` stands for a class, so it shows without scrolling), finds the parent in `nodes`, and the button calls `selectNode` + `requestFlyToNode` only.
- Shared `components/methodDetails.ts` (safe field reading, parameter label, tags, badge colours, contrast calculation); `MethodList` uses it with unchanged behaviour (its tests are untouched and pass).
- Constructor (`constructor`, `__init__`): `constructor()` / `constructor (1 param)`, constructor colour, no badge. No parameters: `name()`, never `(0 params)`. No return type: no arrow.
- Accessibility: the badge shows `pub`/`pro`/`pri` (aria-hidden) plus the full word in an `sr-only` span and as `title`. The parent control is a real `<button>` named "Go to parent class X". The group is labelled with `useId` (no ids from node ids).
- Badge contrast (text on the palette colour, WCAG): public `#60a5fa` with `#111827` 7.1:1; protected `#f59e0b` with `#111827` 8.2:1; private `#6b7280` with white 4.8:1 (dark text on gray-500 would only reach 3.7:1). A unit test asserts ≥ 4.5 for all three.
- No visibility on the node → no badge (only what is known). Method raw dump leaves out the signature keys, and the "Visibility" and raw "Parent" rows are hidden for methods.
- AC-3 deviation: the colour is `VISIBILITY_HEX` as background; the text colour is chosen for contrast.
- AC-10: skin independence follows from the panel not reading the skin; the click is checked to only select the parent and set the pending flight.
- Failed first: `MethodSignature.test.tsx` (module missing) and 4 new `NodeDetails.test.tsx` tests (no signature). One test was wrong at first (spy set after render) and was rewritten to check the store state.

### Review (2026-12-29)

- The name of a method is light text; only a constructor has its color. A private name was gray on dark (about 3.7:1).
- `contrastRatio` moved into the test, its only user.
- `tests/e2e/method-list.spec.ts` was run with a real import, with the signature and the parent button. All 146 Chromium tests and 2,754 UI unit tests pass.
- Not checked: where the keyboard focus goes after the parent button, which disappears with the click.

### File List

- packages/ui/src/features/canvas/components/MethodSignature.tsx (new)
- packages/ui/src/features/canvas/components/MethodSignature.test.tsx (new)
- packages/ui/src/features/canvas/components/methodDetails.ts (new)
- packages/ui/src/features/canvas/components/MethodList.tsx
- packages/ui/src/features/canvas/NodeDetails.tsx
- packages/ui/src/features/canvas/NodeDetails.test.tsx
- tests/e2e/method-list.spec.ts
- docs/epics/epic-14/stories/14-2-method-signature-detail-view.md
