/**
 * Camera after an import
 *
 * Priority: P1 - A new import must be visible
 * Coverage: after an import the whole city is in view. The camera used to fly to a file before
 * the city was laid out, and could end far from it (an almost empty view until a reload).
 */

import path from 'node:path'
import { test, expect } from '../support/fixtures'

const REPOSITORY = path.resolve('tests/fixtures/repositories/medium-ts-repo')

test.describe('Camera after an import @P1', () => {
  test('[P1] should show the whole city', async ({ page, testWorkspace }) => {
    await page.goto(`/workspace/${testWorkspace.id}`)
    await page.getByTestId('toggle-left-panel').click()
    await page.getByTestId('import-codebase-button').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByTestId('type-local').click()
    await dialog.getByTestId('source-input').fill(REPOSITORY)
    await dialog.getByRole('button', { name: /^import$/i }).click()
    await expect(page.getByText('Import Complete', { exact: true })).toBeVisible({
      timeout: 45_000,
    })
    await expect
      .poll(() => page.evaluate(() => window.__canvasStore?.().layoutPositions.size ?? 0), {
        timeout: 30_000,
      })
      .toBeGreaterThan(0)
    // Longer than a camera flight, which would start as the graph arrives
    await page.waitForTimeout(3000)

    const { camera, center } = await page.evaluate(() => {
      const store = window.__canvasStore!()
      const all = [...store.layoutPositions.values()]
      const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2
      return {
        camera: store.camera,
        center: { x: middle(all.map((p) => p.x)), z: middle(all.map((p) => p.z)) },
      }
    })
    expect(camera.target.x).toBeCloseTo(center.x, 1)
    expect(camera.target.z).toBeCloseTo(center.z, 1)
  })
})
