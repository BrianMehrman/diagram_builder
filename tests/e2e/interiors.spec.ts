/**
 * What is inside a class (story 13-14)
 *
 * Priority: P1 - A search for a method must land somewhere you can see
 * Coverage: with a real import (so the methods are where the parser puts them), a flight to a
 * method ends inside its class with the method's room or leaves in front of the camera, a click
 * there picks the method, and x-ray shows the interiors from outside. In both skins. One more
 * case with many classes of many methods checks that the draw calls stay bounded.
 */

import path from 'node:path'
import type { Page } from '@playwright/test'
import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'

const REPOSITORY = path.resolve('tests/fixtures/repositories/interiors-ts-repo')
const SKINS = ['architect', 'gardener'] as const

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

/** The share of pixels that differ clearly between two screenshots, compared in the page */
const differingShare = (page: Page, a: Buffer, b: Buffer) =>
  page.evaluate(
    async ([first, second]) => {
      const load = async (base64: string) => {
        const image = new Image()
        image.src = `data:image/png;base64,${base64}`
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.width
        canvas.height = image.height
        const context = canvas.getContext('2d')!
        context.drawImage(image, 0, 0)
        return context.getImageData(0, 0, image.width, image.height).data
      }
      const [x, y] = await Promise.all([load(first!), load(second!)])
      let differing = 0
      for (let i = 0; i < x.length; i += 4) {
        const delta =
          Math.abs(x[i]! - y[i]!) +
          Math.abs(x[i + 1]! - y[i + 1]!) +
          Math.abs(x[i + 2]! - y[i + 2]!)
        if (delta > 60) differing++
      }
      return differing / (x.length / 4)
    },
    [a.toString('base64'), b.toString('base64')] as const
  )

const idOfClass = (page: Page, label: string) =>
  page.evaluate(
    (name) =>
      window.__canvasStore!().parseResult!.graph.nodes.find(
        (n) => n.type === 'class' && n.metadata.label === name
      )!.id,
    label
  )

/** How much of the interior of a structure shows, 0 when it does not */
const interiorOf = (page: Page, id: string) =>
  page.evaluate((key) => window.__membraneStore?.().fades.get(key)?.interior ?? 0, id)

const boxOf = (page: Page, id: string) =>
  page.evaluate((key) => {
    const { min, max } = window.__canvasStore!().envelopes.byId.get(key)!
    return { min, max }
  }, id)

test.describe('Interiors @P1', () => {
  test('[P1] should find the methods of a real import in the full graph and not in the tier of the city', async ({
    page,
    testWorkspace,
  }) => {
    test.setTimeout(120_000)
    await importRepository(page, testWorkspace.id, 'architect')
    const counts = await page.evaluate(() => {
      const { parseResult, resolver } = window.__canvasStore!()
      const methods = (graph: { nodes: { type: string }[] }) =>
        graph.nodes.filter((node) => node.type === 'method').length
      return {
        full: methods(parseResult!.graph),
        symbolTier: methods(resolver!.getTier(4)),
      }
    })
    // Circle has one method, Invoice has nine (with the constructor)
    expect(counts.full).toBe(10)
    expect(counts.symbolTier).toBe(0)
  })

  for (const skin of SKINS) {
    test(`[P1] should land inside the class of a searched method, with its name in view (${skin})`, async ({
      page,
      testWorkspace,
    }) => {
      test.setTimeout(150_000)
      await importRepository(page, testWorkspace.id, skin)
      const invoice = await idOfClass(page, 'Invoice')
      expect(await interiorOf(page, invoice)).toBe(0)

      await page.keyboard.press('ControlOrMeta+k')
      await page.keyboard.type('badge')
      await expect(page.getByRole('option', { name: /badge/ })).toBeVisible()
      await page.keyboard.press('Enter')
      await expect
        .poll(() => page.evaluate(() => window.__canvasStore!().selectedNodeId), {
          timeout: 15_000,
        })
        .toMatch(/Invoice\.badge$/)
      await expect.poll(() => interiorOf(page, invoice)).toBe(1)

      // The camera is inside the class, near its front, looking at the method
      const { min, max } = await boxOf(page, invoice)
      const { camera } = await page.evaluate(() => window.__canvasStore!())
      expect(camera.position.x).toBeGreaterThan(min.x)
      expect(camera.position.x).toBeLessThan(max.x)
      expect(camera.position.z).toBeGreaterThan(max.z - 0.5)
      expect(camera.position.z).toBeLessThan(max.z)
      expect(camera.target.z).toBeLessThan(camera.position.z - 0.5)
      await expect(page.getByTestId('view-mode-value')).toHaveText(/^(Building|Cell)$/)

      // Clicking in the middle of the view, where the method is, picks the method
      await page.evaluate(() => window.__canvasStore!().selectNode(null))
      const canvas = (await page.locator('canvas').first().boundingBox())!
      await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2)
      await expect
        .poll(() => page.evaluate(() => window.__canvasStore!().selectedNodeId))
        .toMatch(/Invoice\.badge$/)
    })

    test(`[P1] should show the interiors from outside in x-ray mode, and only then (${skin})`, async ({
      page,
      testWorkspace,
    }) => {
      test.setTimeout(150_000)
      await importRepository(page, testWorkspace.id, skin)
      const invoice = await idOfClass(page, 'Invoice')
      const { min, max } = await boxOf(page, invoice)
      // 20 units in front of the class: far outside the reach of its membrane
      await page.evaluate(
        ([x, y, z]) => {
          window.__canvasStore!().setCamera({
            position: { x: x!, y: y! + 4, z: z! + 20 },
            target: { x: x!, y: y!, z: z! },
          })
        },
        [(min.x + max.x) / 2, (min.y + max.y) / 2, max.z] as const
      )
      await page.waitForTimeout(600)
      expect(await interiorOf(page, invoice)).toBe(0)

      await page.evaluate(() => window.__canvasStore!().toggleXRay())
      await expect.poll(() => interiorOf(page, invoice)).toBe(1)
      await page.evaluate(() => window.__canvasStore!().toggleXRay())
      await expect.poll(() => interiorOf(page, invoice)).toBe(0)
    })
  }
})

// Many classes of many methods, with the camera close to the ground: rooms are drawn for the
// near ones only, so the draw calls stay bounded however large the city is
test.describe('Interiors in a large city @P1', () => {
  const FILES = 40
  const CLASSES_PER_FILE = 2
  const METHODS = 12

  const files = Array.from({ length: FILES }, (_, i) =>
    createGraphNode({ id: `file-${i}`, path: `src/area-${i % 8}/file-${i}.ts` })
  )
  const classes = files.flatMap((file, i) =>
    Array.from({ length: CLASSES_PER_FILE }, (_, j) => {
      const node = createGraphNode({
        id: `class-${i}-${j}`,
        type: 'class',
        parentId: file.id,
        path: file.metadata.path,
      })
      return { ...node, metadata: { ...node.metadata, properties: { methodCount: METHODS } } }
    })
  )
  const methods = classes.flatMap((holder) =>
    Array.from({ length: METHODS }, (_, k) => {
      const node = createGraphNode({
        id: `${holder.id}-m${k}`,
        type: 'method',
        parentId: holder.id,
        path: holder.metadata.path,
        label: `${holder.id}.m${k}`,
      })
      return {
        ...node,
        metadata: {
          ...node.metadata,
          properties: { visibility: ['public', 'protected', 'private'][k % 3] },
        },
      }
    })
  )

  for (const skin of SKINS) {
    test(`[P1] should keep the draw calls bounded close to the ground, also in x-ray (${skin})`, async ({
      page,
      testWorkspace,
      mockGraph,
    }, testInfo) => {
      test.slow()
      await page.route(`**/api/workspaces/${testWorkspace.id}/codebases`, (route) =>
        route.fulfill({
          json: {
            count: 1,
            codebases: [
              {
                codebaseId: 'large',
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
      await mockGraph({ nodes: [...files, ...classes, ...methods] })
      await page.goto(`/workspace/${testWorkspace.id}?skin=${skin}`)
      const drawCalls = async () => Number(await page.getByTestId('draw-calls-value').textContent())
      await expect.poll(drawCalls, { timeout: 60_000 }).toBeGreaterThan(0)

      // Close to the ground between the classes of one file
      await page.evaluate(() => {
        const store = window.__canvasStore!()
        const { x, z } = store.layoutPositions.get('class-20-0')!
        store.setCamera({ position: { x, y: 2, z: z + 3 }, target: { x, y: 2, z } })
      })
      await expect
        .poll(() => page.evaluate(() => window.__membraneStore?.().shown.size ?? 0), {
          timeout: 15_000,
        })
        .toBeGreaterThan(0)
      await page.waitForTimeout(3000) // labels load, then the counter updates once a second
      expect(await drawCalls()).toBeLessThan(600)

      await page.evaluate(() => window.__canvasStore!().toggleXRay())
      await page.waitForTimeout(3000)
      const shown = await page.evaluate(() => window.__membraneStore!().shown.size)
      expect(shown).toBeLessThanOrEqual(12)
      expect(await drawCalls()).toBeLessThan(600)

      // From the overview every structure is see-through, not only the near ones
      await page.evaluate(() => {
        const store = window.__canvasStore!()
        const { x, z } = store.layoutPositions.get('class-20-0')!
        store.setCamera({ position: { x, y: 120, z: z + 120 }, target: { x, y: 0, z } })
      })
      await page.waitForTimeout(3000)
      expect(await drawCalls()).toBeLessThan(600)
      const withXRay = await page.screenshot()
      await testInfo.attach(`x-ray-overview-${skin}`, { body: withXRay, contentType: 'image/png' })
      await page.evaluate(() => window.__canvasStore!().toggleXRay())
      await page.waitForTimeout(2000)
      const without = await page.screenshot()
      await testInfo.attach(`overview-${skin}`, { body: without, contentType: 'image/png' })
      // The two pictures differ in many pixels: the city looks different with x-ray
      expect(await differingShare(page, withXRay, without)).toBeGreaterThan(0.01)
    })
  }
})
