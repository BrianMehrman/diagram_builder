/**
 * The garden can be used like the city
 *
 * Priority: P1 - A skin changes how the code looks, not what you can do with it
 * Coverage: a plant reacts to hovering, clicking and double-clicking, and the calls of the
 * selected plant are drawn as vines (stories 13-9 and 13-10).
 */

import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'

test.describe('Garden @P1', () => {
  test('[P1] should hover, select and fly to a plant with the mouse', async ({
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
              codebaseId: 'garden',
              workspaceId: testWorkspace.id,
              source: '/repos/garden',
              type: 'local',
              status: 'completed',
              repositoryId: 'garden-repo',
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
    await page.goto(`/workspace/${testWorkspace.id}`)
    await expect
      .poll(() => page.evaluate(() => window.__canvasStore?.().layoutPositions.size ?? 0), {
        timeout: 45_000,
      })
      .toBeGreaterThan(0)

    // The crown of the tree in the middle of the picture
    const aim = () =>
      page.evaluate(() => {
        const store = window.__canvasStore!()
        const { x, z } = store.layoutPositions.get('Tree')!
        store.setCamera({ position: { x: x + 6, y: 5, z: z + 10 }, target: { x, y: 2, z } })
      })
    await page.evaluate(() => window.__canvasStore!().setActiveSkin('gardener'))
    await aim()
    const read = () =>
      page.evaluate(() => {
        const { hoveredNodeId, selectedNodeId, camera } = window.__canvasStore!()
        return { hoveredNodeId, selectedNodeId, camera: JSON.stringify(camera.position) }
      })

    const box = (await page.locator('canvas').first().boundingBox())!
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await expect
      .poll(async () => {
        await page.mouse.move(x + 1, y)
        await page.mouse.move(x, y)
        return (await read()).hoveredNodeId
      })
      .toBe('Tree')

    await page.mouse.click(x, y)
    await expect.poll(async () => (await read()).selectedNodeId).toBe('Tree')
    await expect(page.getByText('calls', { exact: true })).toBeVisible()

    await page.evaluate(() => window.__canvasStore!().selectNode(null))
    await aim()
    await page.waitForTimeout(1000)
    const { camera } = await read()
    await page.mouse.dblclick(x, y)
    await expect.poll(async () => (await read()).camera, { timeout: 10_000 }).not.toBe(camera)
  })
})
