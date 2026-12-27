/**
 * Which edges of a real import are drawn
 *
 * Priority: P1 - Lines between neighbours hide the ones that matter
 * Coverage: an import inside one folder is not drawn; an import and an implemented interface
 * between two folders are. The graph comes from the real parser (story 13-18).
 */

import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Page } from '@playwright/test'
import { test, expect } from '../support/fixtures'

async function importFolder(page: Page, folder: string) {
  const before = await page.evaluate(() => window.__canvasStore?.().placement?.repositoryId)
  await page.getByTestId('import-codebase-button').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByTestId('type-local').click()
  await dialog.getByTestId('source-input').fill(folder)
  await dialog.getByRole('button', { name: /^import$/i }).click()
  await expect
    .poll(
      () =>
        page.evaluate((previous) => {
          const store = window.__canvasStore?.()
          const isNew = store?.placement?.isOwn && store.placement.repositoryId !== previous
          return Boolean(isNew && store.layoutPositions.size > 0)
        }, before),
      { timeout: 45_000 }
    )
    .toBe(true)
}

/** How many more draw calls the picture takes with the underground pipes than without */
async function drawCallsOfPipes(page: Page): Promise<number> {
  const drawCalls = async () => {
    await page.waitForTimeout(2500) // the counter updates once a second
    return Number(await page.getByTestId('draw-calls-value').textContent())
  }
  const toggle = () => page.evaluate(() => window.__canvasStore!().toggleUndergroundVisible())
  const off = await drawCalls()
  await toggle()
  const on = await drawCalls()
  await toggle()
  return on - off
}

test.describe('Edges between folders @P1', () => {
  test('[P1] should draw edges between folders and not inside one', async ({
    page,
    testWorkspace,
  }, testInfo) => {
    const folder = testInfo.outputPath('repository')
    await mkdir(path.join(folder, 'src/shapes'), { recursive: true })
    await mkdir(path.join(folder, 'src/app'), { recursive: true })
    const write = (name: string, content: string) => writeFile(path.join(folder, name), content)
    const square = (from: string) =>
      `import { Shape } from '${from}'\nexport class Square implements Shape { area() { return 1 } }\n`
    await write('src/shapes/shape.ts', 'export interface Shape { area(): number }\n')
    await write('src/shapes/square.ts', square('./shape'))
    await write('src/app/main.ts', 'export function main() {}\n')

    await page.goto(`/workspace/${testWorkspace.id}`)
    await page.getByTestId('toggle-left-panel').click()
    await importFolder(page, folder)
    const types = await page.evaluate(() =>
      window.__canvasStore!().parseResult!.graph.edges.map((edge) => edge.type as string)
    )
    expect(types).toEqual(expect.arrayContaining(['imports', 'implements']))
    expect(await drawCallsOfPipes(page)).toBe(0)

    await write('src/app/square.ts', square('../shapes/shape'))
    await importFolder(page, folder)
    // Two types of pipe, each with its arrowheads
    expect(await drawCallsOfPipes(page)).toBe(4)
  })
})
