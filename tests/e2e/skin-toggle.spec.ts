/**
 * City and garden are the same place
 *
 * Priority: P1 - The signature feature of Epic 13
 * Coverage: the button and the S key change the skin and nothing else; the skin is in the
 * address and is remembered; searching flies to a plant (story 13-12).
 */

import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'

test.describe('Skin toggle @P1', () => {
  test.beforeEach(async ({ page, testWorkspace, mockGraph }) => {
    await page.route(`**/api/workspaces/${testWorkspace.id}/codebases`, (route) =>
      route.fulfill({
        json: {
          count: 1,
          codebases: [
            {
              codebaseId: 'skins',
              workspaceId: testWorkspace.id,
              source: '/repos/skins',
              type: 'local',
              status: 'completed',
              repositoryId: 'skins-repo',
              importedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        },
      })
    )
    const node = (id: string, type: 'file' | 'class' | 'function', folder: string) =>
      createGraphNode({
        id,
        type,
        path: `src/${folder}/${folder}.ts`,
        label: id,
        ...(type !== 'file' && { parentId: folder }),
      })
    await mockGraph({
      nodes: [
        node('api', 'file', 'api'),
        node('web', 'file', 'web'),
        node('Tree', 'class', 'api'),
        node('sapling', 'function', 'web'),
      ],
      edges: [{ source: 'sapling', target: 'Tree', type: 'calls', metadata: {} }],
    })
  })

  test('[P1] should change only the skin, and remember it', async ({ page, testWorkspace }) => {
    const skin = page.getByTestId('active-skin')
    const open = async (query = '') => {
      await page.goto(`/workspace/${testWorkspace.id}${query}`)
      await expect
        .poll(() => page.evaluate(() => window.__canvasStore?.().layoutPositions.size ?? 0), {
          timeout: 45_000,
        })
        .toBeGreaterThan(0)
    }
    await open()
    await expect(skin).toHaveAttribute('data-value', 'architect')

    await page.evaluate(() => {
      const store = window.__canvasStore!()
      const { x, z } = store.layoutPositions.get('Tree')!
      store.selectNode('Tree')
      store.setCamera({ position: { x: x + 6, y: 5, z: z + 10 }, target: { x, y: 2, z } })
    })
    // The camera comes to rest
    const read = () =>
      page.evaluate(() => {
        const { camera, selectedNodeId, lodLevel, citySettings, visibleLayers, layoutPositions } =
          window.__canvasStore!()
        const settings = [selectedNodeId, lodLevel, citySettings, visibleLayers]
        return JSON.stringify([camera, settings, [...layoutPositions]])
      })
    await expect
      .poll(async () => {
        const before = await read()
        await page.waitForTimeout(700)
        return (await read()) === before
      })
      .toBe(true)
    const before = await read()

    await page.getByTestId('skin-gardener').click()
    await expect(skin).toHaveAttribute('data-value', 'gardener')
    await page.waitForTimeout(1500)
    expect(await read()).toBe(before)
    await expect.poll(() => new URL(page.url()).searchParams.get('skin')).toBe('gardener')

    await page.keyboard.press('s')
    await expect(skin).toHaveAttribute('data-value', 'architect')
    await page.waitForTimeout(1500)
    expect(await read()).toBe(before)

    // Remembered without the address; the address wins, but is not remembered
    await page.keyboard.press('s')
    await open()
    await expect(skin).toHaveAttribute('data-value', 'gardener')
    await open('?skin=architect')
    await expect(skin).toHaveAttribute('data-value', 'architect')
    await open()
    await expect(skin).toHaveAttribute('data-value', 'gardener')
  })

  test('[P1] should fly to a plant that was searched for', async ({ page, testWorkspace }) => {
    await page.goto(`/workspace/${testWorkspace.id}?skin=gardener`)
    await expect(page.getByTestId('active-skin')).toHaveAttribute('data-value', 'gardener')
    await expect
      .poll(() => page.evaluate(() => window.__canvasStore?.().layoutPositions.size ?? 0), {
        timeout: 45_000,
      })
      .toBeGreaterThan(0)
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type('sapling')
    await page.keyboard.press('Enter')
    const distance = () =>
      page.evaluate(() => {
        const { camera, layoutPositions } = window.__canvasStore!()
        const { x, z } = layoutPositions.get('sapling')!
        return Math.hypot(camera.target.x - x, camera.target.z - z)
      })
    await expect.poll(distance, { timeout: 10_000 }).toBeLessThan(0.1)
  })
})
