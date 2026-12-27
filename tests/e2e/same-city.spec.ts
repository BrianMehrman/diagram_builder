/**
 * Same repository, same city
 *
 * Priority: P1 - People find their way by remembering where things are
 * Coverage: a repository imported from two folders gives exactly the same city. Git imports use
 * a new folder every time, so nothing may depend on it (story 13-6).
 */

import { cp } from 'node:fs/promises'
import path from 'node:path'
import type { Page } from '@playwright/test'
import { test, expect } from '../support/fixtures'

const REPOSITORY = path.resolve('tests/fixtures/repositories/medium-ts-repo')

/** Imports the folder and returns the position of every node, by its id without the folder */
async function importedCity(page: Page, folder: string) {
  await page.getByTestId('import-codebase-button').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByTestId('type-local').click()
  await dialog.getByTestId('source-input').fill(folder)
  await dialog.getByRole('button', { name: /^import$/i }).click()

  const positions = () =>
    page.evaluate(
      (prefix) =>
        [...(window.__canvasStore?.().layoutPositions ?? [])]
          .filter(([id]) => id.includes(prefix))
          .map(([id, { x, y, z }]) => [id.replace(prefix, ''), x, y, z] as const),
      `${folder}/`
    )
  await expect.poll(async () => (await positions()).length, { timeout: 45_000 }).toBeGreaterThan(0)
  return Object.fromEntries((await positions()).map(([id, ...at]) => [id, at]))
}

test.describe('Same repository, same city @P1', () => {
  test('[P1] should not depend on the folder of the import', async ({
    page,
    testWorkspace,
  }, testInfo) => {
    const copies = [testInfo.outputPath('first'), testInfo.outputPath('another-place', 'second')]
    for (const copy of copies) await cp(REPOSITORY, copy, { recursive: true })

    await page.goto(`/workspace/${testWorkspace.id}`)
    await page.getByTestId('toggle-left-panel').click()
    const first = await importedCity(page, copies[0]!)
    const second = await importedCity(page, copies[1]!)

    expect(Object.keys(first).length).toBeGreaterThan(20)
    expect(second).toEqual(first)
  })
})
