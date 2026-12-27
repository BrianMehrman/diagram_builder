/**
 * The city stays in place
 *
 * Priority: P1 - People find their way by remembering where things are
 * Coverage: a repository is changed and imported again. Files that are still there keep their
 * place, and someone else who opens the import sees the same city (story 13-8).
 */

import { cp, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Page } from '@playwright/test'
import { test, expect } from '../support/fixtures'

const REPOSITORY = path.resolve('tests/fixtures/repositories/medium-ts-repo')

/** The position of every file, once the city is stored and drawn */
async function storedCity(page: Page): Promise<Record<string, unknown>> {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const store = window.__canvasStore?.()
          return store?.placement?.isOwn === true && store.layoutPositions.size > 0
        }),
      { timeout: 45_000 }
    )
    .toBe(true)
  return page.evaluate(() =>
    Object.fromEntries(
      [...window.__canvasStore!().layoutPositions].filter(([id]) => id.startsWith('file:'))
    )
  )
}

async function importFolder(page: Page, folder: string) {
  await page.getByTestId('import-codebase-button').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByTestId('type-local').click()
  await dialog.getByTestId('source-input').fill(folder)
  await dialog.getByRole('button', { name: /^import$/i }).click()
}

test.describe('The city stays in place @P1', () => {
  test('[P1] should keep files in place after a new import, for everyone', async ({
    page,
    context,
    testWorkspace,
  }, testInfo) => {
    const folder = testInfo.outputPath('repository')
    await cp(REPOSITORY, folder, { recursive: true })

    await page.goto(`/workspace/${testWorkspace.id}`)
    await page.getByTestId('toggle-left-panel').click()
    await importFolder(page, folder)
    const before = await storedCity(page)
    expect(Object.keys(before).length).toBeGreaterThan(5)

    // First in the alphabet and large, so a city planned from nothing would look different
    const functions = Array.from({ length: 9 }, (_, i) => `export function a${i}() {}\n`)
    await writeFile(path.join(folder, 'src', 'aaa.ts'), functions.join(''))
    const added = `file:${path.join(folder, 'src', 'aaa.ts')}`
    const firstRepository = await page.evaluate(
      () => window.__canvasStore!().placement?.repositoryId
    )
    await importFolder(page, folder)
    await expect
      .poll(
        () =>
          page.evaluate((first) => {
            // There is no store while the canvas is being replaced
            const id = window.__canvasStore?.().placement?.repositoryId
            return id !== undefined && id !== first
          }, firstRepository),
        { timeout: 45_000 }
      )
      .toBe(true)
    const after = await storedCity(page)

    expect(after[added]).toBeDefined()
    expect(after).toMatchObject(before)
    expect(Object.keys(after)).toHaveLength(Object.keys(before).length + 1)

    const someoneElse = await context.newPage()
    await someoneElse.goto(`/workspace/${testWorkspace.id}`)
    expect(await storedCity(someoneElse)).toEqual(after)
  })
})
