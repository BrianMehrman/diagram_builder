# Browser tests

Five journeys through the whole application, in a real browser (Playwright, Chromium). **CI does not
run them**: run them on your machine before you push a branch (see `CLAUDE.md`). Every feature is
tested next to the code, with Vitest (`npm test`), and that is what a pull request is checked with.

| File | Journey |
| --- | --- |
| `explore.spec.ts` | Import a repository, look inside a class, search and fly, change the controls and the skin, export a PNG |
| `shared-link.spec.ts` | Copy the link of a viewpoint, and open it signed out |
| `collaboration.spec.ts` | Two people see each other move |
| `garden.spec.ts` | Hover, click and double-click on plants; panels do not overlap; labels use the font of the app |
| `underground.spec.ts` | The pipes can be seen on the real picture, in both skins |

## When to add one

A browser test is the last resort. Each takes 5 to 20 seconds, because the machine that runs them has
no graphics card; hundreds of Vitest tests take that long. First ask what could tell you the same:

1. A function: a Vitest test (`.test.ts`).
2. A component or a page: Testing Library (`.test.tsx`).
3. The 3D scene (what is drawn, where, clicks, draw calls): the real scene without a graphics card,
   see `packages/ui/src/features/canvas/skins/conformanceHarness.tsx`.
4. A route: supertest, in `packages/api`.
5. Only when the answer needs real pixels, a real browser feature, or all parts together: here.
   Prefer a `test.step` in one of the journeys over a new file.

CI does not run these tests, so a feature that only they check is not protected there. Write the fast
test first.

## Running

The tests use the running app, or start it (`./scripts/init.sh` starts Neo4j and Redis too).

```bash
npx playwright install chromium            # once
npm run test:e2e -- --project=chromium     # all
npm run test:e2e -- explore --headed       # one, visible
npm run test:e2e:ui                        # step through
npm run test:e2e:report                    # last report
```

`TEST_USER_EMAIL` and `TEST_USER_PASSWORD` choose the user that signs in; the default is the built-in
development user. Failed tests leave a screenshot, a video and a trace in `test-results/`.

Frame rate is not a test, because it depends on the machine: `npm run perf -- <workspaceId>`.

## Writing

- `testWorkspace` makes a real workspace and removes it afterwards. `mockGraph` answers the graph
  requests; call it before `page.goto`.
- Wait for a state (`expect.poll`, `toBeVisible`), not for a time.
- `window.__canvasStore()` reads the state of the scene, in development only.
