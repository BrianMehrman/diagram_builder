/**
 * Journey 5: underground pipes can be seen
 *
 * A layer that is drawn but invisible tells nobody anything, and only the real picture shows it:
 * the ground is drawn over the pipes. Imports and inheritance, in both skins, in one page.
 */

import type { Page } from '@playwright/test'
import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'
import { cityIsThere, showImported } from '../support/helpers/city'

const HIDE_PAGE =
  'body * { visibility: hidden !important } canvas { visibility: visible !important }'

/** A picture of the city alone, taken when it no longer changes */
async function picture(page: Page): Promise<string> {
  const take = async () =>
    (await page.locator('canvas').first().screenshot({ style: HIDE_PAGE })).toString('base64')
  let last = await take()
  await expect
    .poll(
      async () => {
        const previous = last
        last = await take()
        return last === previous
      },
      { timeout: 20_000, intervals: [700] }
    )
    .toBe(true)
  return last
}

/** Pixels at least 3:1 brighter than before: how many are pale or blue, and how many are orange */
const brighter = (page: Page, before: string, after: string, blueOfOrange: number) =>
  page.evaluate(
    async ([a, b, limit]) => {
      const read = async (base64: string) => {
        const image = new Image()
        image.src = `data:image/png;base64,${base64}`
        await image.decode()
        const canvas = new OffscreenCanvas(image.width, image.height)
        const context = canvas.getContext('2d')!
        context.drawImage(image, 0, 0)
        return context.getImageData(0, 0, image.width, image.height).data
      }
      // Relative luminance and contrast as WCAG 2 defines them
      const linear = (v: number) =>
        v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4
      const light = (d: Uint8ClampedArray, i: number) =>
        0.2126 * linear(d[i]!) + 0.7152 * linear(d[i + 1]!) + 0.0722 * linear(d[i + 2]!)
      const [old, now] = await Promise.all([read(a), read(b)])
      const count = { imports: 0, inheritance: 0 }
      for (let i = 0; i < now.length; i += 4) {
        if ((light(now, i) + 0.05) / (light(old, i) + 0.05) < 3) continue
        count[now[i + 2]! > now[i]! * limit ? 'imports' : 'inheritance']++
      }
      return count
    },
    [before, after, blueOfOrange] as const
  )

test('imports and inheritance stand out from the ground, in both skins', async ({
  page,
  testWorkspace,
  mockGraph,
}) => {
  await showImported(page, testWorkspace.id)
  await mockGraph({
    nodes: ['api', 'web', 'app'].map((folder) =>
      createGraphNode({ id: folder, path: `src/${folder}/${folder}.ts` })
    ),
    edges: [
      { source: 'web', target: 'api', type: 'imports', metadata: {} },
      { source: 'app', target: 'api', type: 'extends', metadata: {} },
    ],
  })
  await page.goto(`/workspace/${testWorkspace.id}`)
  await cityIsThere(page)
  const isOn = () => page.evaluate(() => window.__canvasStore!().citySettings.undergroundVisible)

  // Imports are blue in the city and pale in the garden, inheritance is orange in both
  for (const [skin, blueOfOrange] of [
    ['architect', 1],
    ['gardener', 0.55],
  ] as const) {
    await test.step(skin, async () => {
      await page.evaluate((id) => window.__canvasStore!().setActiveSkin(id), skin)
      const off = await picture(page)
      await page.keyboard.press('u')
      await expect.poll(isOn).toBe(true)
      const pipes = await brighter(page, off, await picture(page), blueOfOrange)
      expect(pipes.imports).toBeGreaterThan(60)
      expect(pipes.inheritance).toBeGreaterThan(60)
      await page.keyboard.press('u')
      await expect.poll(isOn).toBe(false)
    })
  }
})
