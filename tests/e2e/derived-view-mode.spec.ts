/**
 * Where the camera is decides the view mode (story 13-13)
 *
 * Priority: P1 - Entering a structure is movement, not a change of scene
 * Coverage: searching for a method flies the camera inside the class that holds it, the HUD says
 * Building or Cell, the panel controls and the skin buttons stay, and Home brings back the city.
 */

import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'
import type { Page } from '@playwright/test'

/** Whether the camera is inside the box of the structure, as the app itself sees it */
const isInside = (page: Page, id: string) =>
  page.evaluate((nodeId) => {
    const { camera, envelopes } = window.__canvasStore!()
    const box = envelopes.byId.get(nodeId)
    if (!box) return false
    const { x, y, z } = camera.position
    return (
      x >= box.min.x &&
      x <= box.max.x &&
      y >= box.min.y &&
      y <= box.max.y &&
      z >= box.min.z &&
      z <= box.max.z
    )
  }, id)

test.describe('Derived view mode @P1', () => {
  test.beforeEach(async ({ page, testWorkspace, mockGraph }) => {
    await page.route(`**/api/workspaces/${testWorkspace.id}/codebases`, (route) =>
      route.fulfill({
        json: {
          count: 1,
          codebases: [
            {
              codebaseId: 'derived',
              workspaceId: testWorkspace.id,
              source: '/repos/derived',
              type: 'local',
              status: 'completed',
              repositoryId: 'derived-repo',
              importedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        },
      })
    )
    const node = (id: string, type: 'file' | 'class' | 'function' | 'method', parentId?: string) =>
      createGraphNode({
        id,
        type,
        path: `src/${id}.ts`,
        label: id,
        ...(parentId && { parentId }),
      })
    await mockGraph({
      nodes: [
        node('api', 'file'),
        node('web', 'file'),
        node('Tree', 'class', 'api'),
        node('grow', 'method', 'Tree'),
        node('sapling', 'function', 'web'),
      ],
      edges: [{ source: 'sapling', target: 'Tree', type: 'calls', metadata: {} }],
    })
  })

  for (const skin of ['architect', 'gardener']) {
    test(`[P1] should fly inside the class of a searched method and come back with Home (${skin})`, async ({
      page,
      testWorkspace,
    }) => {
      await page.goto(`/workspace/${testWorkspace.id}?skin=${skin}`)
      await expect(page.getByTestId('active-skin')).toHaveAttribute('data-value', skin)
      await expect
        .poll(() => page.evaluate(() => window.__canvasStore?.().layoutPositions.size ?? 0), {
          timeout: 45_000,
        })
        .toBeGreaterThan(0)
      const view = page.getByTestId('view-mode-value')
      await expect(view).toHaveText(skin === 'gardener' ? 'Garden' : 'City')
      expect(await isInside(page, 'Tree')).toBe(false)

      await page.keyboard.press('ControlOrMeta+k')
      await page.keyboard.type('grow')
      await expect(page.getByRole('option', { name: /grow/ })).toBeVisible()
      await page.keyboard.press('Enter')

      // The flight ends with the method selected, and the camera inside the class that holds it
      await expect
        .poll(() => page.evaluate(() => window.__canvasStore!().selectedNodeId), {
          timeout: 10_000,
        })
        .toBe('grow')
      expect(await isInside(page, 'Tree')).toBe(true)
      await expect(view).toHaveText(
        skin === 'gardener' ? /^(Plant|Inside plant)$/ : /^(Building|Cell)$/
      )
      // Nothing was swapped: the same world is still drawn
      await expect(page.getByTestId('active-layout')).toHaveAttribute('data-value', 'city')

      // The controls of the world and the skin buttons are still there
      await expect(page.getByTestId('skin-architect')).toBeVisible()
      await expect(page.getByTestId('skin-gardener')).toBeVisible()
      await page.getByTestId('toggle-right-panel').click()
      await expect(page.getByTestId('atmosphere-toggle-panel')).toBeVisible()
      await expect(page.getByTestId('height-encoding-selector')).toBeVisible()
      await expect(page.getByTestId('edge-tier-controls')).toBeVisible()
      await page.getByTestId('toggle-right-panel').click()
      await page.waitForTimeout(400) // the panel slides away

      // The camera stays where the flight put it: nothing tilts or moves it away
      const stay = await page.evaluate(() => window.__canvasStore!().camera.position)
      await page.waitForTimeout(1500)
      expect(await page.evaluate(() => window.__canvasStore!().camera.position)).toEqual(stay)
      expect(await isInside(page, 'Tree')).toBe(true)

      // Home goes back to the overview of the city
      await page.keyboard.press('Home')
      // The camera passes out of the structure on the way: wait until it has come to rest
      await expect
        .poll(() => page.evaluate(() => window.__canvasStore!().isFlying), { timeout: 10_000 })
        .toBe(false)
      await expect(view).toHaveText(skin === 'gardener' ? 'Garden' : 'City')
      expect(await isInside(page, 'Tree')).toBe(false)
      const { camera, layoutPositions } = await page.evaluate(() => {
        const store = window.__canvasStore!()
        return { camera: store.camera, layoutPositions: [...store.layoutPositions.values()] }
      })
      const middle = {
        x: layoutPositions.reduce((sum, p) => sum + p.x, 0) / layoutPositions.length,
        z: layoutPositions.reduce((sum, p) => sum + p.z, 0) / layoutPositions.length,
      }
      // Looking at the middle of the whole city from above, not at one file
      expect(camera.position.y).toBeGreaterThan(5)
      expect(Math.hypot(camera.target.x - middle.x, camera.target.z - middle.z)).toBeLessThan(
        Math.max(...layoutPositions.map((p) => Math.hypot(p.x - middle.x, p.z - middle.z)), 1)
      )
    })
  }
})
