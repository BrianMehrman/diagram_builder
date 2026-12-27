/**
 * Coverage glow E2E Tests
 *
 * Priority: P1 - Lighting must not make a large city slower
 * Coverage: with test coverage on every node, switching Lighting on adds no draw calls to speak
 * of (the glow is one instanced mesh, not a light per building), and it is visible.
 *
 * Same city as city-performance.spec.ts. Frame rate depends on the machine, so it is printed,
 * not asserted. Set GLOW_SHOTS=<dir> to save screenshots.
 */

import type { Page } from '@playwright/test'
import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'

const FILES = 300
const FUNCTIONS_PER_FILE = 4

const withCoverage = (node: ReturnType<typeof createGraphNode>, testCoverage: number) => {
  node.metadata.properties = { ...node.metadata.properties, testCoverage }
  return node
}

const topFiles = ['index.ts', 'vite.config.ts', 'README.ts'].map((path, i) =>
  withCoverage(createGraphNode({ id: `top-${i}`, path }), 90)
)
const files = Array.from({ length: FILES }, (_, i) =>
  withCoverage(createGraphNode({ id: `file-${i}`, path: `src/area-${i % 20}/file-${i}.ts` }), 90)
)
// Coverage on every function: from none (0) up to full (100)
const functions = files.flatMap((file, i) =>
  Array.from({ length: FUNCTIONS_PER_FILE }, (_, j) =>
    withCoverage(
      createGraphNode({
        id: `function-${i}-${j}`,
        type: 'function',
        parentId: file.id,
        path: file.metadata.path,
      }),
      ((i * FUNCTIONS_PER_FILE + j) * 7) % 101
    )
  )
)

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

/** Frames per second over a short time */
const fps = (page: Page, ms = 3000) =>
  page.evaluate(
    (duration) =>
      new Promise<number>((resolve) => {
        let frames = 0
        const start = performance.now()
        const tick = () => {
          frames++
          if (performance.now() - start >= duration) resolve((frames * 1000) / duration)
          else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      }),
    ms
  )

test.describe('Coverage glow @P1', () => {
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
    await mockGraph({ nodes: [...topFiles, ...files, ...functions] })
    await page.goto(`/workspace/${testWorkspace.id}`)
    await expect.poll(() => drawCalls(page), { timeout: 60_000 }).toBeGreaterThan(0)
  })

  test('[P1] should add almost no draw calls with Lighting on for every node', async ({ page }) => {
    await lookAt(page, 'function-150-0', 40)
    await expect
      .poll(() => page.evaluate(() => window.__canvasStore!().lodLevel))
      .toBeGreaterThanOrEqual(3)
    await page.waitForTimeout(3000)

    const shots = process.env.GLOW_SHOTS
    const drawsOff = await drawCalls(page)
    const fpsOff = await fps(page)
    if (shots) await page.screenshot({ path: `${shots}/glow-off.png` })

    await page.evaluate(() => window.__canvasStore!().toggleAtmosphereOverlay('lighting'))
    expect(
      await page.evaluate(() => window.__canvasStore!().citySettings.atmosphereOverlays.lighting)
    ).toBe(true)
    await page.waitForTimeout(3000)

    const drawsOn = await drawCalls(page)
    const fpsOn = await fps(page)
    if (shots) await page.screenshot({ path: `${shots}/glow-on.png` })

    console.log(
      `Lighting off: ${drawsOff} draws, ${fpsOff.toFixed(1)} fps; on: ${drawsOn} draws, ${fpsOn.toFixed(1)} fps`
    )
    // One instanced mesh, however many buildings are covered
    expect(drawsOn).toBeLessThanOrEqual(drawsOff + 3)
    expect(drawsOn).toBeGreaterThanOrEqual(drawsOff)
  })
})
