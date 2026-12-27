/**
 * Buildings on the plot of their file
 *
 * Priority: P1 - A building must show which file it belongs to
 * Coverage: a real import, because made-up graphs hid this: they had the `parentId` that real
 * imports lacked, and every building of a folder stood on one shared plot (story 13-17).
 */

import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { test, expect } from '../support/fixtures'

// More than 3 files: smaller folders share one plot
const FILES = ['alpha', 'beta', 'gamma', 'delta', 'epsilon']

test.describe('Buildings on their plots @P1', () => {
  test('[P1] should put each building on the plot of its own file', async ({
    page,
    testWorkspace,
  }, testInfo) => {
    const repository = testInfo.outputPath('repository')
    await mkdir(path.join(repository, 'src', 'area'), { recursive: true })
    await writeFile(path.join(repository, 'src', 'index.ts'), 'export const start = 1\n')
    for (const name of FILES) {
      await writeFile(
        path.join(repository, 'src', 'area', `${name}.ts`),
        `export class ${name}Class { run() {} }\nexport function ${name}One() {}\n`
      )
    }

    await page.goto(`/workspace/${testWorkspace.id}`)
    await page.getByTestId('toggle-left-panel').click()
    await page.getByTestId('import-codebase-button').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByTestId('type-local').click()
    await dialog.getByTestId('source-input').fill(repository)
    await dialog.getByRole('button', { name: /^import$/i }).click()
    await expect
      .poll(() => page.evaluate(() => window.__canvasStore?.().layoutPositions.size ?? 0), {
        timeout: 45_000,
      })
      .toBeGreaterThan(0)

    // For each building in the folder, the file whose plot center is nearest
    const nearest = await page.evaluate(() => {
      const positions = [...window.__canvasStore!().layoutPositions].filter(([id]) =>
        id.includes('/src/area/')
      )
      const nameOf = (id: string) => /area\/(\w+)\.ts/.exec(id)?.[1] ?? id
      const files = positions.filter(([id]) => id.startsWith('file:'))
      return positions
        .filter(([id]) => /^(class|function):/.test(id))
        .map(([id, at]) => {
          const distances = files.map(([fileId, file]) => ({
            file: nameOf(fileId),
            distance: Math.hypot(file.x - at.x, file.z - at.z),
          }))
          distances.sort((a, b) => a.distance - b.distance)
          return { own: nameOf(id), nearest: distances[0]?.file }
        })
    })
    expect(nearest).toHaveLength(FILES.length * 2)
    for (const building of nearest) expect(building.nearest).toBe(building.own)

    // The tightest city still keeps the plots of all files apart
    const spread = () =>
      page.evaluate(() => {
        const files = [...window.__canvasStore!().layoutPositions].filter(([id]) =>
          id.startsWith('file:')
        )
        const between = files.flatMap(([, a], i) =>
          files.slice(i + 1).map(([, b]) => Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)))
        )
        const radii = files.map(([, { x, z }]) => Math.hypot(x, z))
        return { closest: Math.min(...between), radius: Math.max(...radii) }
      })
    const normal = await spread()
    await page.getByTestId('toggle-right-panel').click()
    await page.getByTestId('density-slider').fill('0.2')
    await expect.poll(async () => (await spread()).radius).toBeLessThan(normal.radius)
    // Two functions on a plot make it 6 wide, a file with one constant 4
    expect((await spread()).closest).toBeGreaterThanOrEqual(5)
  })
})
