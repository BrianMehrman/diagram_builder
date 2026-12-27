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

  test('[P1] should keep the stored city, and drop the selection, when a slow graph arrives', async ({
    page,
    testWorkspace,
  }, testInfo) => {
    // Slower than the page asks for the import's status, and than the city takes to be stored
    let downloads = 0
    await page.route('**/api/graph/*/parse-result*', async (route) => {
      downloads += 1
      await new Promise((done) => setTimeout(done, 3000))
      await route.continue()
    })
    const folders = ['first', 'second'].map((name) => testInfo.outputPath(name))
    for (const folder of folders) await cp(REPOSITORY, folder, { recursive: true })

    await page.goto(`/workspace/${testWorkspace.id}`)
    await page.getByTestId('toggle-left-panel').click()
    await importFolder(page, folders[0]!)
    const first = await storedCity(page)
    // Time for a second download to arrive, if there were one
    await page.waitForTimeout(4000)
    expect(await page.evaluate(() => window.__canvasStore!().placement?.isOwn)).toBe(true)
    expect(downloads).toBe(1)

    await page.evaluate((id) => window.__canvasStore!().selectNode(id), Object.keys(first)[0]!)
    await importFolder(page, folders[1]!)
    await expect
      .poll(
        () => page.evaluate(() => window.__canvasStore?.().parseResult?.graph.metadata.rootPath),
        {
          timeout: 45_000,
        }
      )
      .toBe(folders[1])
    expect(await page.evaluate(() => window.__canvasStore!().selectedNodeId)).toBeNull()
  })
})
