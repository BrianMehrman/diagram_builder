/**
 * City camera at level of detail 3
 *
 * Priority: P1 - Moving the camera must not move the camera
 * Coverage: at level of detail 3 the layout follows the group nearest to the camera. A new
 * layout used to make the canvas frame the whole city again, pulling the camera (and a shared
 * link's camera) back to the overview. The camera must stay where it was put.
 */

import type { Page } from '@playwright/test'
import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'

const modules = Array.from({ length: 6 }, (_, i) =>
  createGraphNode({ id: `mod-${i}`, type: 'module', label: `area-${i}`, path: `src/area-${i}` })
)
const files = Array.from({ length: 60 }, (_, i) =>
  createGraphNode({
    id: `file-${i}`,
    parentId: `mod-${i % 6}`,
    path: `src/area-${i % 6}/file-${i}.ts`,
  })
)
const functions = files.flatMap((file) =>
  [0, 1].map((j) =>
    createGraphNode({
      id: `${file.id}-fn-${j}`,
      type: 'function',
      parentId: file.id,
      path: file.metadata.path,
    })
  )
)

const drawCalls = async (page: Page) =>
  Number(await page.getByTestId('draw-calls-value').textContent())

test.describe('City camera at level of detail 3 @P1', () => {
  test('[P1] should keep the camera where it was put', async ({
    page,
    testWorkspace,
    mockGraph,
  }) => {
    await page.route(`**/api/workspaces/${testWorkspace.id}/codebases`, (route) =>
      route.fulfill({
        json: {
          count: 1,
          codebases: [
            {
              codebaseId: 'c1',
              workspaceId: testWorkspace.id,
              source: '/repos/c1',
              type: 'local',
              status: 'completed',
              repositoryId: 'repo-1',
              importedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        },
      })
    )
    await mockGraph({ nodes: [...modules, ...files, ...functions] })
    await page.goto(`/workspace/${testWorkspace.id}`)
    await expect.poll(() => drawCalls(page), { timeout: 60_000 }).toBeGreaterThan(0)
    // The city is framed once, then the nearest group is found
    await expect
      .poll(() => page.evaluate(() => window.__canvasStore!().focusedGroupId), { timeout: 15_000 })
      .not.toBeNull()

    const target = await page.evaluate(() => {
      const store = window.__canvasStore!()
      const p = [...store.layoutPositions.values()][10]!
      // 70 above the middle of the scene is level of detail 3
      store.setCamera({
        position: { x: p.x, y: 70, z: p.z },
        target: { x: p.x, y: 0, z: p.z - 20 },
      })
      return { x: p.x, z: p.z }
    })

    await expect.poll(() => page.evaluate(() => window.__canvasStore!().lodLevel)).toBe(3)
    // Long enough for the nearest-group update (300 ms) and a layout after it
    await page.waitForTimeout(2500)

    const camera = await page.evaluate(() => window.__canvasStore!().camera.position)
    expect(camera.y).toBeCloseTo(70, 3)
    expect(camera.x).toBeCloseTo(target.x, 3)
    expect(camera.z).toBeCloseTo(target.z, 3)
  })
})
