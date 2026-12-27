/**
 * City Performance E2E Tests
 *
 * Priority: P1 - Large codebases must stay usable
 * Coverage: Draw calls stay low, and batched buildings can still be selected
 *
 * Frame rate depends on the machine, so these tests limit draw calls instead: they decide
 * the frame rate and are the same everywhere. Measure frame rate with `npm run perf`.
 */

import type { Page } from '@playwright/test'
import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'

const FILES = 300
const FUNCTIONS_PER_FILE = 4

// A few files in the top-most folder, as in most repositories, around 20 folders of files
const topFiles = ['index.ts', 'vite.config.ts', 'README.ts'].map((path, i) =>
  createGraphNode({ id: `top-${i}`, path })
)
const files = Array.from({ length: FILES }, (_, i) =>
  createGraphNode({ id: `file-${i}`, path: `src/area-${i % 20}/file-${i}.ts` })
)
const functions = files.flatMap((file, i) =>
  Array.from({ length: FUNCTIONS_PER_FILE }, (_, j) =>
    createGraphNode({
      id: `function-${i}-${j}`,
      type: 'function',
      parentId: file.id,
      path: file.metadata.path,
    })
  )
)

// As many interfaces, enums and variables as in a real import of this size
const smallNodes = files.flatMap((file, i) =>
  (['interface', 'enum', 'variable'] as const).map((type) =>
    createGraphNode({ id: `${type}-${i}`, type, parentId: file.id, path: file.metadata.path })
  )
)

/** Look at a node from the given height, so it is in the middle of the view */
const lookAt = (page: Page, nodeId: string, height: number) =>
  page.evaluate(
    ([id, y]) => {
      const store = window.__canvasStore!()
      const { x, z } = store.layoutPositions.get(id)!
      store.setCamera({ position: { x, y, z: z + 1 }, target: { x, y: 0, z } })
    },
    [nodeId, height] as const
  )

const drawCalls = async (page: Page) =>
  Number(await page.getByTestId('draw-calls-value').textContent())

for (const skin of ['architect', 'gardener'] as const) {
  test.describe(`City performance, ${skin} @P1`, () => {
    // Drawing this many nodes without a graphics card is slow while other tests run
    test.slow()

    test.beforeEach(async ({ page, testWorkspace, mockGraph }) => {
      await page.route(`**/api/workspaces/${testWorkspace.id}/codebases`, (route) =>
        route.fulfill({
          json: {
            count: 1,
            codebases: [
              {
                codebaseId: 'large-codebase',
                workspaceId: testWorkspace.id,
                source: '/repos/large',
                type: 'local',
                status: 'completed',
                repositoryId: 'large-repo',
                importedAt: '2026-01-01T00:00:00.000Z',
              },
            ],
          },
        })
      )
      await mockGraph({ nodes: [...topFiles, ...files, ...functions, ...smallNodes] })
      await page.goto(`/workspace/${testWorkspace.id}`)
      await expect.poll(() => drawCalls(page), { timeout: 60_000 }).toBeGreaterThan(0)
      await page.evaluate((id) => window.__canvasStore!().setActiveSkin(id), skin)
    })

    test('[P1] should draw 2,403 nodes with few draw calls', async ({ page }) => {
      await expect.poll(() => drawCalls(page)).toBeGreaterThan(20)
      expect(await drawCalls(page)).toBeLessThan(200)

      await lookAt(page, 'function-150-0', 40)
      await page.waitForTimeout(3000) // labels load, then the counter updates once a second

      expect(await drawCalls(page)).toBeLessThan(600)
    })

    test('[P1] should select a function building by clicking it', async ({ page }) => {
      await lookAt(page, 'function-150-2', 15)
      await page.waitForTimeout(500)
      const box = (await page.locator('canvas').first().boundingBox())!

      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)

      await expect
        .poll(() => page.evaluate(() => window.__canvasStore!().selectedNodeId))
        .toBe('function-150-2')
    })
  })
}
