/**
 * Journey 1: import a repository and explore it
 *
 * The one test of the whole chain: dialog, parser, database, API, city, panels. Everything after
 * the import needs that real import, so it shares it; each step names what failed.
 */

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { test, expect } from '../support/fixtures'
import { cityIsThere } from '../support/helpers/city'

const REPOSITORY = path.resolve('tests/fixtures/repositories/interiors-ts-repo')

test('import a repository, look inside a class, fly to a method and come back', async ({
  page,
  testWorkspace,
}) => {
  test.setTimeout(120_000)
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  const read = <T>(what: (store: ReturnType<NonNullable<Window['__canvasStore']>>) => T) =>
    page.evaluate(`(${what.toString()})(window.__canvasStore())`) as Promise<T>
  const select = (type: string, label: string) =>
    page.evaluate(
      ([wantedType, wantedLabel]) => {
        const store = window.__canvasStore!()
        const node = store.parseResult!.graph.nodes.find(
          (n) => n.type === wantedType && n.metadata.label === wantedLabel
        )
        store.selectNode(node!.id)
      },
      [type, label] as const
    )
  const view = page.getByTestId('view-mode-value')

  await test.step('import a local folder', async () => {
    await page.goto(`/workspace/${testWorkspace.id}?skin=architect`)
    await page.getByTestId('toggle-left-panel').click()
    await page.getByTestId('import-codebase-button').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByTestId('type-local').click()
    await dialog.getByTestId('source-input').fill(REPOSITORY)
    await dialog.getByRole('button', { name: /^import$/i }).click()
    await expect(page.getByText('Import Complete', { exact: true })).toBeVisible({
      timeout: 60_000,
    })
    await cityIsThere(page)
    await page.getByTestId('toggle-left-panel').click()
  })

  await test.step('the camera shows the whole city', async () => {
    await expect(view).toHaveText('City')
    const { camera, places } = await read(({ camera, layoutPositions }) => ({
      camera,
      places: [...layoutPositions.values()],
    }))
    const width = (axis: 'x' | 'z') => {
      const all = places.map((place) => place[axis])
      return Math.max(...all) - Math.min(...all)
    }
    const away = Math.hypot(
      camera.position.x - camera.target.x,
      camera.position.y - camera.target.y,
      camera.position.z - camera.target.z
    )
    expect(camera.position.y).toBeGreaterThan(5)
    expect(away).toBeGreaterThan(Math.max(width('x'), width('z')) * 0.5)
  })

  await test.step('a class lists its methods, and a file its metrics', async () => {
    await select('class', 'Invoice')
    const list = page.getByRole('list', { name: 'Methods (9)' })
    const row = (name: string) => list.getByRole('listitem').filter({ hasText: name })
    await expect(list.getByRole('listitem')).toHaveCount(9)
    // Without scrolling the panel
    await expect(list.getByRole('listitem').first()).toBeInViewport()
    await expect(row('addLine')).toContainText('(1 param)')
    await expect(row('total')).toContainText('→ number')
    await expect(row('empty')).toContainText('static')
    // badge() makes a Circle: the call was found by the parser and stored
    const calls = page.getByTestId('call-relationships')
    await expect(calls.getByRole('button', { name: /^badge calls Circle/ }).first()).toBeVisible()

    await select('method', 'Invoice.tax')
    await expect(page.getByTestId('method-signature')).toContainText('tax()')
    await expect(page.getByTestId('method-signature').getByTitle('protected')).toBeVisible()

    await select('file', 'Invoice.ts')
    const metrics = page.getByTestId('file-metrics')
    await expect(metrics.getByRole('term').filter({ hasText: 'Classes' })).toBeVisible()
    await expect(metrics).toContainText(/low|medium|high/)
  })

  await test.step('a search flies inside the class of the method', async () => {
    await page.keyboard.press('ControlOrMeta+k')
    await page.keyboard.type('badge')
    await expect(page.getByRole('option', { name: /badge/ })).toBeVisible()
    await page.keyboard.press('Enter')
    await expect
      .poll(() => read(({ selectedNodeId }) => selectedNodeId), { timeout: 15_000 })
      .toMatch(/Invoice\.badge$/)
    await expect.poll(() => read(({ isFlying }) => isFlying)).toBe(false)
    await expect(view).toHaveText(/^(Building|Cell)$/)
    const { position, box } = await read(({ camera, envelopes, parseResult }) => ({
      position: camera.position,
      box: envelopes.byId.get(
        parseResult!.graph.nodes.find((n) => n.metadata.label === 'Invoice')!.id
      )!,
    }))
    for (const axis of ['x', 'y', 'z'] as const) {
      expect(position[axis]).toBeGreaterThan(box.min[axis])
      expect(position[axis]).toBeLessThan(box.max[axis])
    }
  })

  await test.step('a click in the middle picks the method', async () => {
    await page.evaluate(() => window.__canvasStore!().selectNode(null))
    const canvas = (await page.locator('canvas').first().boundingBox())!
    await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2)
    await expect.poll(() => read(({ selectedNodeId }) => selectedNodeId)).toMatch(/Invoice\.badge$/)
  })

  await test.step('C changes the real controls and does not turn the camera', async () => {
    const look = () =>
      page.evaluate(() => {
        const { x, y, z, w } = window.__threeCamera!.quaternion
        return [x, y, z, w]
      })
    const before = await look()
    for (const mode of ['fly', 'orbit']) {
      await page.keyboard.press('c')
      await expect.poll(() => read(({ controlMode }) => controlMode)).toBe(mode)
      await page.waitForTimeout(300)
      const turned = (await look()).reduce((sum, part, i) => sum + part * before[i]!, 0)
      expect(2 * Math.acos(Math.min(1, Math.abs(turned)))).toBeLessThan(0.01)
    }
  })

  await test.step('Home shows the city again, and S the garden from the same place', async () => {
    await page.keyboard.press('Home')
    await expect(view).toHaveText('City', { timeout: 15_000 })
    await expect.poll(() => read(({ isFlying }) => isFlying)).toBe(false)
    const place = () => read(({ camera }) => Object.values(camera.position))
    const before = await place()
    await page.keyboard.press('s')
    await expect(view).toHaveText('Garden')
    await expect(page).toHaveURL(/skin=gardener/)
    ;(await place()).forEach((value, i) => expect(value).toBeCloseTo(before[i]!, 1))
  })

  await test.step('export a real PNG', async () => {
    await page.getByTestId('toggle-right-panel').click()
    await page.getByTestId('export-button').click()
    const dialog = page.getByTestId('export-dialog')
    await dialog.getByText('PNG', { exact: false }).first().click()
    await dialog.getByTestId('export-submit-button').click()
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Download' }).click(),
    ])
    expect(download.suggestedFilename()).toMatch(/\.png$/)
    const file = await readFile(await download.path())
    expect(file.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    expect(file.length).toBeGreaterThan(1000)
  })

  expect(pageErrors).toEqual([])
})
