/**
 * Underground pipes can be seen
 *
 * Priority: P1 - A layer that is drawn but invisible tells nobody anything
 * Coverage: the contrast between the pipes and the ground, the colors that tell imports from
 * inheritance, and that turning the layer off gives the old picture back (story 13-20).
 */

import type { Page } from '@playwright/test'
import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'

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

/** The pixels that are different and at least 3:1 brighter than before, and their mean color */
const brighter = (page: Page, before: string, after: string) =>
  page.evaluate(
    async ([a, b]) => {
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
      let count = 0
      const sum = [0, 0, 0]
      for (let i = 0; i < now.length; i += 4) {
        if ((light(now, i) + 0.05) / (light(old, i) + 0.05) < 3) continue
        count++
        for (const channel of [0, 1, 2]) sum[channel]! += now[i + channel]!
      }
      const [red, , blue] = sum.map((total) => total / Math.max(count, 1))
      return { count, red: red!, blue: blue! }
    },
    [before, after] as const
  )

const files = ['api', 'web'].map((folder) =>
  createGraphNode({ id: folder, path: `src/${folder}/${folder}.ts` })
)

test.describe('Underground pipes @P1', () => {
  for (const [skin, type] of [
    ['architect', 'imports'],
    ['architect', 'extends'],
    ['gardener', 'imports'],
    ['gardener', 'extends'],
  ] as const) {
    test(`[P1] ${skin}: should show a line for ${type} that stands out from the ground`, async ({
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
                codebaseId: 'two-files',
                workspaceId: testWorkspace.id,
                source: '/repos/two-files',
                type: 'local',
                status: 'completed',
                repositoryId: 'two-files-repo',
                importedAt: '2026-01-01T00:00:00.000Z',
              },
            ],
          },
        })
      )
      await mockGraph({
        nodes: files,
        edges: [{ source: 'web', target: 'api', type, metadata: {} }],
      })
      await page.goto(`/workspace/${testWorkspace.id}`)
      await expect
        .poll(() => page.evaluate(() => window.__canvasStore?.().layoutPositions.size ?? 0), {
          timeout: 45_000,
        })
        .toBeGreaterThan(0)
      await page.evaluate((id) => window.__canvasStore!().setActiveSkin(id), skin)
      const off = await picture(page)

      await page.keyboard.press('u')
      await expect
        .poll(() => page.evaluate(() => window.__canvasStore!().citySettings.undergroundVisible))
        .toBe(true)
      const pipe = await brighter(page, off, await picture(page))
      console.log('PIPE', skin, type, JSON.stringify(pipe))
      expect(pipe.count).toBeGreaterThan(100)
      if (type === 'imports' && skin === 'architect') {
        expect(pipe.blue).toBeGreaterThan(pipe.red + 40)
      } else if (type === 'imports') {
        // Pale, where inheritance is a strong orange
        expect(pipe.blue).toBeGreaterThan(pipe.red * 0.55)
      } else if (skin === 'gardener') {
        expect(pipe.blue).toBeLessThan(pipe.red * 0.5)
      } else expect(pipe.red).toBeGreaterThan(pipe.blue + 40)

      await page.keyboard.press('u')
      await expect
        .poll(() => page.evaluate(() => window.__canvasStore!().citySettings.undergroundVisible))
        .toBe(false)
      expect((await picture(page)) === off, 'the picture is as before').toBe(true)
    })
  }
})
