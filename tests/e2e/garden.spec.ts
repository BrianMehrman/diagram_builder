/**
 * Journey 4: use the garden with the mouse, on a small window
 *
 * What only a real browser can tell: pointer hits on the drawn plants, panels that do not cover
 * each other, and labels in any script drawn without asking another site for a font.
 */

import type { Locator } from '@playwright/test'
import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'
import { cityIsThere, showImported } from '../support/helpers/city'

const NAMES = ['café', 'Łódź', 'Привет', 'ユーザー', '日本語', '🏙️ city', '한국어']

const node = (id: string, type: 'file' | 'class' | 'function', folder: string) =>
  createGraphNode({
    id,
    type,
    path: `src/${folder}/${folder}.ts`,
    label: id,
    ...(type !== 'file' && { parentId: folder }),
  })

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

test('hover, select and fly to a plant, with panels apart and local fonts', async ({
  page,
  testWorkspace,
  mockGraph,
}) => {
  await page.setViewportSize({ width: 1280, height: 680 })
  const otherSites: string[] = []
  await page.route(
    (url) => url.protocol.startsWith('http') && !['localhost', '127.0.0.1'].includes(url.hostname),
    (route) => {
      otherSites.push(route.request().url())
      return route.abort()
    }
  )
  const font = page.waitForResponse((r) => r.url().endsWith('NotoSans-Regular.ttf'))
  await showImported(page, testWorkspace.id)
  await mockGraph({
    nodes: [
      node('api', 'file', 'api'),
      node('web', 'file', 'web'),
      node('Tree', 'class', 'api'),
      node('sapling', 'function', 'web'),
      ...NAMES.map((name) => node(name, 'function', 'web')),
    ],
    edges: [{ source: 'sapling', target: 'Tree', type: 'calls', metadata: {} }],
  })
  await page.goto(`/workspace/${testWorkspace.id}?skin=gardener`)
  await cityIsThere(page)

  /** The crown of the tree in the middle of the picture */
  const aim = () =>
    page.evaluate(() => {
      const store = window.__canvasStore!()
      const { x, z } = store.layoutPositions.get('Tree')!
      store.setCamera({ position: { x: x + 6, y: 5, z: z + 10 }, target: { x, y: 2, z } })
    })
  const read = () =>
    page.evaluate(() => {
      const { hoveredNodeId, selectedNodeId, camera } = window.__canvasStore!()
      return { hoveredNodeId, selectedNodeId, camera: camera.position }
    })
  const box = (await page.locator('canvas').first().boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]

  await test.step('hover and select', async () => {
    await aim()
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
  })

  await test.step('no panel covers another', async () => {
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
    await page.getByTestId('toggle-right-panel').click()
    const tools = page.getByTestId('right-panel')
    // It slides in: wait until it is all in the window
    await expect
      .poll(async () => {
        const at = await tools.boundingBox()
        return at ? Math.round(at.x + at.width) : 0
      })
      .toBe(1280)
    await expectApart({ ...parts, tools })
    await tools.getByLabel('Close tools panel').click()
    await expect(page.getByTestId('toggle-right-panel')).toHaveAttribute('aria-expanded', 'false')
  })

  await test.step('a double-click flies there', async () => {
    await page.evaluate(() => window.__canvasStore!().selectNode(null))
    await aim()
    await page.waitForTimeout(500)
    const before = (await read()).camera
    await page.mouse.dblclick(x, y)
    await expect
      .poll(async () => {
        const { camera } = await read()
        return Math.hypot(camera.x - before.x, camera.y - before.y, camera.z - before.z)
      })
      .toBeGreaterThan(1)
  })

  await test.step('labels in every script use the font of the app', async () => {
    await page.evaluate(() => {
      const store = window.__canvasStore!()
      const at = store.layoutPositions.get('日本語')!
      store.setCamera({ position: { x: at.x, y: 15, z: at.z + 1 }, target: { ...at, y: 0 } })
    })
    expect((await font).ok()).toBe(true)
    // Time for the labels to be built: they would ask for a font only then
    await page.waitForTimeout(2000)
    expect(otherSites).toEqual([])
  })
})
