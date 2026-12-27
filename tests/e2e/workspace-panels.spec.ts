/**
 * Panels, skin words and the debug layout with a real import
 *
 * Priority: P1 - Panels that cover each other cannot be used
 * Coverage: the node details, the minimap, the map button and the Tools panel never overlap, on
 * a small and a large window; the garden does not call itself a city; the folder spheres of the
 * debug layout stand apart.
 */

import path from 'node:path'
import type { Locator, Page } from '@playwright/test'
import { test, expect } from '../support/fixtures'

const REPOSITORY = path.resolve('tests/fixtures/repositories/medium-ts-repo')

async function importRepository(page: Page, workspaceId: string, query: string) {
  await page.goto(`/workspace/${workspaceId}?${query}`)
  await page.getByTestId('toggle-left-panel').click()
  await page.getByTestId('import-codebase-button').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByTestId('type-local').click()
  await dialog.getByTestId('source-input').fill(REPOSITORY)
  await dialog.getByRole('button', { name: /^import$/i }).click()
  await expect(page.getByText('Import Complete', { exact: true })).toBeVisible({ timeout: 60_000 })
  await expect
    .poll(() => page.evaluate(() => window.__canvasStore?.().layoutPositions.size ?? 0), {
      timeout: 30_000,
    })
    .toBeGreaterThan(0)
  await page.getByTestId('toggle-left-panel').click()
}

async function expectApart(parts: Record<string, Locator>) {
  const boxes = await Promise.all(
    Object.entries(parts).map(async ([name, part]) => {
      const box = await part.boundingBox()
      if (!box) throw new Error(`${name} is not there`)
      return { name, ...box }
    })
  )
  boxes.forEach((a, i) =>
    boxes.slice(i + 1).forEach((b) => {
      const isApart =
        a.x + a.width <= b.x ||
        b.x + b.width <= a.x ||
        a.y + a.height <= b.y ||
        b.y + b.height <= a.y
      expect(isApart, `${a.name} and ${b.name} overlap`).toBe(true)
    })
  )
}

test.describe('Workspace panels @P1', () => {
  for (const size of [
    { width: 1280, height: 680 },
    { width: 1720, height: 1000 },
  ]) {
    test(`[P1] should not cover each other at ${size.width}x${size.height}`, async ({
      page,
      testWorkspace,
    }) => {
      test.setTimeout(120_000)
      await page.setViewportSize(size)
      await importRepository(page, testWorkspace.id, 'skin=gardener')
      await page.evaluate(() => {
        const { parseResult, selectNode } = window.__canvasStore!()
        selectNode(parseResult!.graph.nodes.find(({ type }) => type === 'function')!.id)
      })
      const details = page.getByTestId('node-details')
      const parts = {
        details,
        minimap: page.getByRole('region', { name: 'Minimap overview' }),
        map: page.getByRole('button', { name: 'Show Map' }),
        search: page.locator('nav#search'),
        hud: page.getByLabel('Workspace statistics'),
      }
      await expectApart(parts)
      // Long paths wrap: nothing sticks out at the side
      expect(await details.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
      await details.getByRole('button', { name: 'Deselect Node' }).scrollIntoViewIfNeeded()

      await page.getByTestId('toggle-right-panel').click()
      await page.waitForTimeout(500)
      const tools = page.getByTestId('right-panel')
      await expectApart({ ...parts, tools })
      await expect(tools).not.toContainText(/\bcity\b|building/i)
      await expect(page.getByTestId('view-mode-value')).toHaveText('Garden')

      // The close button of the Tools panel is free
      await tools.getByLabel('Close tools panel').click()
      await expect(page.getByTestId('toggle-right-panel')).toHaveAttribute('aria-expanded', 'false')
    })
  }

  test('[P1] should stand the folder spheres of the debug layout apart', async ({
    page,
    testWorkspace,
  }) => {
    test.setTimeout(120_000)
    await importRepository(page, testWorkspace.id, 'layout=basic3d')
    const spheres = () =>
      page.evaluate(() =>
        [...window.__canvasStore!().clusters.values()].map(({ centroid, radius, label }) => ({
          x: centroid.x,
          z: centroid.z,
          radius,
          label,
        }))
      )
    await expect.poll(async () => (await spheres()).length).toBeGreaterThan(2)
    const all = await spheres()
    all.forEach((a, i) =>
      all.slice(i + 1).forEach((b) => {
        const distance = Math.hypot(a.x - b.x, a.z - b.z)
        expect(distance, `${a.label} and ${b.label}`).toBeGreaterThan(a.radius + b.radius)
      })
    )
  })
})
