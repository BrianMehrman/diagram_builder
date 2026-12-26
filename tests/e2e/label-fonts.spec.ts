/**
 * Label Font E2E Tests
 *
 * Priority: P1 - The app must work offline and behind a firewall
 * Coverage: 3D labels are drawn with the bundled font and cause no request to another site
 *
 * troika-three-text fetches fonts from cdn.jsdelivr.net for characters its font lacks. These
 * tests fail on any request to another origin, with names the bundled font cannot draw
 * (Japanese, emoji) as well as names it can.
 */

import type { Page } from '@playwright/test'
import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'

const NAMES = ['UserService', 'café', 'Łódź', 'Привет', 'ユーザー', '日本語', '🏙️ city', '한국어']

const files = NAMES.map((name, i) =>
  createGraphNode({ id: `file-${i}`, label: `${name}.ts`, path: `src/${name}/${name}.ts` })
)
const functions = NAMES.map((name, i) =>
  createGraphNode({
    id: `function-${i}`,
    type: 'function',
    label: name,
    parentId: `file-${i}`,
    path: `src/${name}/${name}.ts`,
  })
)

/** Requests to any site but this machine (the app and its API), collected and refused */
const refuseOtherSites = async (page: Page) => {
  const attempted: string[] = []
  await page.route(
    (url) => url.protocol.startsWith('http') && !['localhost', '127.0.0.1'].includes(url.hostname),
    (route) => {
      attempted.push(route.request().url())
      return route.abort()
    }
  )
  return attempted
}

test.describe('Label fonts @P1', () => {
  test.slow()

  test('[P1] should draw labels with no request to another site', async ({
    page,
    testWorkspace,
    mockGraph,
  }) => {
    const attempted = await refuseOtherSites(page)
    const fontResponse = page.waitForResponse((r) => r.url().endsWith('NotoSans-Regular.ttf'))
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))

    await page.route(`**/api/workspaces/${testWorkspace.id}/codebases`, (route) =>
      route.fulfill({
        json: {
          count: 1,
          codebases: [
            {
              codebaseId: 'label-codebase',
              workspaceId: testWorkspace.id,
              source: '/repos/labels',
              type: 'local',
              status: 'completed',
              repositoryId: 'label-repo',
              importedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        },
      })
    )
    await mockGraph({ nodes: [...files, ...functions] })
    await page.goto(`/workspace/${testWorkspace.id}`)
    await expect
      .poll(() => page.evaluate(() => window.__canvasStore?.().layoutPositions.size ?? 0), {
        timeout: 60_000,
      })
      .toBeGreaterThan(0)

    // Look at the city from close up, where every label is drawn
    await page.evaluate(() => {
      const store = window.__canvasStore!()
      const { x, z } = store.layoutPositions.get('function-0')!
      store.setCamera({ position: { x, y: 15, z: z + 1 }, target: { x, y: 0, z } })
    })

    // The font comes from this app, and the labels are given time to be built
    expect((await fontResponse).ok()).toBe(true)
    await page.waitForTimeout(3000)

    expect(attempted).toEqual([])
    expect(pageErrors).toEqual([])
    // The scene is still drawing
    await expect
      .poll(async () => Number(await page.getByTestId('draw-calls-value').textContent()))
      .toBeGreaterThan(0)
  })
})
