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
const differingShare = (page: Page, a: Buffer, b: Buffer, threshold = 60) =>
  page.evaluate(
    async ([first, second, limit]) => {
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
        if (delta > limit!) differing++
      }
      return differing / (x.length / 4)
    },
    [a.toString('base64'), b.toString('base64'), threshold] as const
  )

/**
 * How far a picture is from two others, where those two differ from each other: the mean
 * difference per color channel over those pixels, for `near` and for `far`.
 */
const distanceWhereTheyDiffer = (page: Page, subject: Buffer, near: Buffer, far: Buffer) =>
  page.evaluate(
    async (pictures) => {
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
      const [s, n, f] = await Promise.all(pictures.map(load))
      const gap = (a: Uint8ClampedArray, b: Uint8ClampedArray, i: number) =>
        Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!)
      let count = 0
      let toNear = 0
      let toFar = 0
      for (let i = 0; i < s!.length; i += 4) {
        if (gap(n!, f!, i) <= 12) continue
        count++
        toNear += gap(s!, n!, i)
        toFar += gap(s!, f!, i)
      }
      return {
        pixels: count,
        toNear: toNear / Math.max(count, 1),
        toFar: toFar / Math.max(count, 1),
      }
    },
    [subject, near, far].map((buffer) => buffer.toString('base64'))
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

/** Searches for a method by its name and waits until the flight has ended in its class */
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
      await expect(page.getByTestId('view-mode-value')).toHaveText(
        skin === 'gardener' ? /^(Plant|Inside plant)$/ : /^(Building|Cell)$/
      )

      // Clicking in the middle of the view, where the method is, picks the method
      await page.evaluate(() => window.__canvasStore!().selectNode(null))
      const canvas = (await page.locator('canvas').first().boundingBox())!
      await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2)
      await expect
        .poll(() => page.evaluate(() => window.__canvasStore!().selectedNodeId))
        .toMatch(/Invoice\.badge$/)
    })

    test(`[P1] should not dim the class of a searched method after Home (${skin})`, async ({
      page,
      testWorkspace,
    }, testInfo) => {
      test.setTimeout(150_000)
      await importRepository(page, testWorkspace.id, skin)
      await searchMethod(page, 'badge')
      await page.keyboard.press('Home')
      await expect
        .poll(() => page.evaluate(() => window.__canvasStore!().isFlying), { timeout: 10_000 })
        .toBe(false)
      await page.waitForTimeout(1500)
      // Look at the whole city from above, as Home does, so that every structure is in view
      await page.evaluate(() => {
        const store = window.__canvasStore!()
        store.setCamera({
          position: { x: 0, y: 70, z: 45 },
          target: { x: 0, y: 0, z: 0 },
        })
      })
      await page.waitForTimeout(1000)
      // A selected class would tilt the camera toward itself, and a method does not
      await page.evaluate(() => window.__canvasStore!().toggleCameraTiltAssist())
      // The middle of the view: the details of the selected node and the HUD stay out of it
      const clip = { x: 230, y: 70, width: 640, height: 560 }
      const shot = async (id: string | null) => {
        await page.evaluate((key) => window.__canvasStore!().selectNode(key), id)
        await page.waitForTimeout(600)
        return page.screenshot({ clip })
      }
      const method = await shot(await page.evaluate(() => window.__canvasStore!().selectedNodeId))
      expect(await page.evaluate(() => window.__canvasStore!().selectedNodeId)).toMatch(/badge$/)
      // The garden marks the plant of a selected method as if the plant were selected. The city
      // does not mark the building, so there the city with nothing selected is the reference.
      const undimmed = await shot(skin === 'gardener' ? await idOfClass(page, 'Invoice') : null)
      // Nothing of the city is the selected node: all of it is dimmed
      const dimmed = await shot('no-such-node')
      await testInfo.attach(`home-after-method-${skin}`, { body: method, contentType: 'image/png' })
      await testInfo.attach(`home-undimmed-${skin}`, {
        body: undimmed,
        contentType: 'image/png',
      })
      await testInfo.attach(`home-all-dimmed-${skin}`, { body: dimmed, contentType: 'image/png' })
      // Where dimming changes the picture, the one after a method search must look undimmed
      const { pixels, toNear, toFar } = await distanceWhereTheyDiffer(
        page,
        method,
        undimmed,
        dimmed
      )
      expect(pixels).toBeGreaterThan(200)
      expect(toNear).toBeLessThan(toFar / 3)
    })

    test(`[P1] should fly to a room or a cluster of leaves on a double-click (${skin})`, async ({
      page,
      testWorkspace,
    }) => {
      test.setTimeout(150_000)
      await importRepository(page, testWorkspace.id, skin)
      await searchMethod(page, 'badge')
      const place = () =>
        page.evaluate(() => {
          const { camera } = window.__canvasStore!()
          return camera.position
        })
      const arrived = await place()
      // Nudge the camera away, with nothing selected, then double-click where the method is
      await page.evaluate((from) => {
        const store = window.__canvasStore!()
        store.selectNode(null)
        store.setCamera({
          position: { ...from, x: from.x + 0.4 },
          target: store.camera.target,
        })
      }, arrived)
      await page.waitForTimeout(500)
      const view = (await page.locator('canvas').first().boundingBox())!
      await page.mouse.dblclick(view.x + view.width / 2, view.y + view.height / 2)
      await expect
        .poll(async () => Math.abs((await place()).x - arrived.x), { timeout: 10_000 })
        .toBeLessThan(0.05)
      expect(await page.evaluate(() => window.__canvasStore!().selectedNodeId)).toMatch(/badge$/)
      expect(await page.evaluate(() => window.__canvasStore!().pendingFlyToNodeId)).toBeNull()
    })

    test(`[P1] should show the methods of an interface inside it, near and in x-ray, and pick the interface (${skin})`, async ({
      page,
      testWorkspace,
    }, testInfo) => {
      test.setTimeout(150_000)
      await importRepository(page, testWorkspace.id, skin)
      const shape = await page.evaluate(() => {
        const { graph } = window.__canvasStore!().parseResult!
        const node = graph.nodes.find(
          (n) => n.type === 'interface' && n.metadata.label === 'Shape'
        )!
        return {
          id: node.id,
          properties: node.metadata.properties,
          methods: graph.nodes.filter((n) => n.parentId === node.id).length,
        }
      })
      // The API sends the names, in the order of the source; no node stands for a method
      expect(shape.properties?.methodCount).toBe(3)
      expect(shape.properties?.methods).toEqual(['area', 'perimeter', 'describe'])
      expect(shape.methods).toBe(0)

      const { min, max } = await boxOf(page, shape.id)
      const middle = [(min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2] as const
      // Where a flight ends: inside, at the front, looking in
      await page.evaluate(
        ([x, y, z]) => {
          window.__canvasStore!().setCamera({
            position: { x: x!, y: y!, z: z! - 0.1 },
            target: { x: x!, y: y!, z: z! - 5 },
          })
        },
        [middle[0], middle[1], max.z] as const
      )
      await expect.poll(() => interiorOf(page, shape.id)).toBe(1)
      await page.waitForTimeout(800)
      await testInfo.attach(`interface-inside-${skin}`, {
        body: await page.screenshot(),
        contentType: 'image/png',
      })

      // Whatever is clicked inside, the interface is picked, never an id that is not a node
      const canvas = (await page.locator('canvas').first().boundingBox())!
      const picked = new Set<string>()
      for (let row = 1; row <= 7; row++) {
        for (let column = 1; column <= 7; column++) {
          await page.evaluate(() => window.__canvasStore!().selectNode(null))
          await page.mouse.click(
            canvas.x + (canvas.width * column) / 8,
            canvas.y + (canvas.height * row) / 8
          )
          const id = await page.evaluate(() => window.__canvasStore!().selectedNodeId)
          if (id) picked.add(id)
        }
      }
      expect(picked.has(shape.id)).toBe(true)
      const known = await page.evaluate(
        (ids) =>
          ids.every((id) =>
            window.__canvasStore!().parseResult!.graph.nodes.some((node) => node.id === id)
          ),
        [...picked]
      )
      expect(known).toBe(true)

      // X-ray shows the same interior from outside
      await page.evaluate(
        ([x, y, z]) => {
          const store = window.__canvasStore!()
          store.selectNode(null)
          store.setCamera({
            position: { x: x!, y: y!, z: z! + 25 },
            target: { x: x!, y: y!, z: z! },
          })
          store.toggleXRay()
        },
        [middle[0], middle[1], max.z] as const
      )
      await expect.poll(() => interiorOf(page, shape.id)).toBe(1)
      await page.waitForTimeout(800)
      await testInfo.attach(`interface-xray-${skin}`, {
        body: await page.screenshot(),
        contentType: 'image/png',
      })
    })

    test(`[P1] should arrive looking at the method in Fly mode, and switch modes without a jump (${skin})`, async ({
      page,
      testWorkspace,
    }) => {
      test.setTimeout(150_000)
      await importRepository(page, testWorkspace.id, skin)
      // Fly mode: C toggles the controls
      await page.keyboard.press('c')
      await expect.poll(() => page.evaluate(() => window.__canvasStore!().controlMode)).toBe('fly')
      const look = () =>
        page.evaluate(() => {
          const camera = window.__threeCamera!
          const { camera: view } = window.__canvasStore!()
          const q = camera.quaternion
          // The way the camera looks: the quaternion applied to (0, 0, -1)
          const [x, y, z, w] = [q.x, q.y, q.z, q.w]
          const f = {
            x: 2 * (x * z + w * y) * -1,
            y: 2 * (y * z - w * x) * -1,
            z: -(1 - 2 * (x * x + y * y)),
          }
          const to = {
            x: view.target.x - camera.position.x,
            y: view.target.y - camera.position.y,
            z: view.target.z - camera.position.z,
          }
          const length = Math.hypot(to.x, to.y, to.z) || 1
          return {
            dot: (f.x * to.x + f.y * to.y + f.z * to.z) / length,
            quaternion: [x, y, z, w],
          }
        })
      await searchMethod(page, 'badge')
      await page.waitForTimeout(500)
      expect(await page.evaluate(() => window.__canvasStore!().controlMode)).toBe('fly')
      // Inside the class, with the method in front of the camera
      expect((await look()).dot).toBeGreaterThan(0.999)

      // Switching to Orbit and back right after the flight turns nothing
      const angleTo = (a: number[], b: number[]) =>
        2 * Math.acos(Math.min(1, Math.abs(a.reduce((sum, v, i) => sum + v * b[i]!, 0))))
      const before = (await look()).quaternion
      await page.keyboard.press('c')
      await page.waitForTimeout(600)
      expect(await page.evaluate(() => window.__canvasStore!().controlMode)).toBe('orbit')
      expect(angleTo(before, (await look()).quaternion)).toBeLessThan(0.01)
      await page.keyboard.press('c')
      await page.waitForTimeout(600)
      expect(angleTo(before, (await look()).quaternion)).toBeLessThan(0.01)

      // Nothing turns the camera when no flight runs: a new target of the store changes nothing
      await page.evaluate(() => {
        const store = window.__canvasStore!()
        store.setCameraTarget({ x: 500, y: 0, z: 500 })
      })
      await page.waitForTimeout(600)
      expect(angleTo(before, (await look()).quaternion)).toBeLessThan(0.01)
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
