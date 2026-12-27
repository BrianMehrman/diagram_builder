/**
 * The camera scales with the structures around it (story 13-15)
 *
 * Priority: P1 - Walking into a room must not clip through its walls, and a held key must not
 * cross a building in a blink
 * Coverage: with a real import, in both skins: far from everything the drawing camera has the
 * exact defaults (near 0.1, fov 75, far 10000); after a flight to a method the near plane is
 * small; in fly mode a key held for a short time moves the camera little inside a building and
 * far over the city; back Home the defaults are exact again.
 */

import path from 'node:path'
import type { Page } from '@playwright/test'
import { test, expect } from '../support/fixtures'

const REPOSITORY = path.resolve('tests/fixtures/repositories/interiors-ts-repo')
const SKINS = ['architect', 'gardener'] as const

/** What the canvas always used */
const DEFAULT_NEAR = 0.1

async function importRepository(page: Page, workspaceId: string, skin: string) {
  await page.goto(`/workspace/${workspaceId}?skin=${skin}`)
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
  // The city is framed and the interface has settled
  await page.waitForTimeout(2500)
}

/** The camera that draws, with the numbers the projection is made from */
const drawingCamera = (page: Page) =>
  page.evaluate(() => {
    const camera = window.__threeCamera as
      | { near: number; far: number; fov: number; position: { x: number; y: number; z: number } }
      | undefined
    if (!camera) throw new Error('No drawing camera')
    const { x, y, z } = camera.position
    return { near: camera.near, far: camera.far, fov: camera.fov, position: { x, y, z } }
  })

async function searchMethod(page: Page, name: string) {
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type(name)
  await expect(page.getByRole('option', { name: new RegExp(name) })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect
    .poll(() => page.evaluate(() => window.__canvasStore!().selectedNodeId), { timeout: 15_000 })
    .toMatch(new RegExp(`${name}$`))
  await expect.poll(() => page.evaluate(() => window.__canvasStore!().isFlying)).toBe(false)
}

/** Holds the key for a moment and returns how far the drawing camera went */
async function holdForward(page: Page, milliseconds: number) {
  const before = (await drawingCamera(page)).position
  await page.keyboard.down('w')
  await page.waitForTimeout(milliseconds)
  await page.keyboard.up('w')
  const after = (await drawingCamera(page)).position
  return Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z)
}

test.describe('Interior camera @P1', () => {
  for (const skin of SKINS) {
    test(`[P1] should scale near plane and fly speed with the structures around (${skin})`, async ({
      page,
      testWorkspace,
    }) => {
      test.setTimeout(180_000)
      await importRepository(page, testWorkspace.id, skin)

      // Far from every structure: exactly what the canvas always had
      await expect.poll(() => drawingCamera(page).then(({ near }) => near)).toBe(DEFAULT_NEAR)
      const city = await drawingCamera(page)
      expect(city.far).toBe(10_000)
      expect(city.fov).toBe(75)

      // A flight to a method ends inside its class: the near plane is small there
      await searchMethod(page, 'badge')
      await expect
        .poll(() => drawingCamera(page).then(({ near }) => near), { timeout: 10_000 })
        .toBeLessThanOrEqual(0.03)
      const inside = await drawingCamera(page)
      expect(inside.near).toBeGreaterThan(0)
      expect(inside.far).toBe(10_000)
      expect(inside.fov).toBe(75)

      // Fly mode: a held key moves the camera only a little inside a building
      await page.evaluate(() => window.__canvasStore!().toggleControlMode())
      await expect.poll(() => page.evaluate(() => window.__canvasStore!().controlMode)).toBe('fly')
      await page.waitForTimeout(600)
      const inBuilding = await holdForward(page, 300)
      expect(inBuilding).toBeGreaterThan(0.1)
      expect(inBuilding).toBeLessThan(2)

      // Home: the whole city, the defaults, and far more distance for the same key press
      await page.keyboard.press('Home')
      await expect.poll(() => page.evaluate(() => window.__canvasStore!().isFlying)).toBe(false)
      await expect.poll(() => drawingCamera(page).then(({ near }) => near)).toBe(DEFAULT_NEAR)
      await page.waitForTimeout(600)
      const overCity = await holdForward(page, 300)
      expect(overCity).toBeGreaterThan(8)
      expect(overCity).toBeGreaterThan(inBuilding * 5)
    })
  }
})
