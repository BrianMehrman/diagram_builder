/**
 * Every kind of node in a real import
 *
 * Priority: P1 - The city has to show the whole codebase and what it depends on
 * Coverage: interfaces, enums, variables and external libraries of an imported folder are in the
 * city, and libraries keep their place when another one is added (story 13-19).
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

const positionsOf = (page: Page) =>
  page.evaluate(() => Object.fromEntries(window.__canvasStore!().layoutPositions))

test.describe('Every kind of node @P1', () => {
  test('[P1] should show interfaces, enums, variables and libraries', async ({
    page,
    testWorkspace,
  }, testInfo) => {
    const folder = testInfo.outputPath('repository')
    await mkdir(folder, { recursive: true })
    const write = (name: string, content: string) => writeFile(path.join(folder, name), content)
    await write('package.json', '{"name":"kinds","dependencies":{"react":"^19.0.0"}}')
    await write(
      'types.ts',
      'export interface Shape { area(): number }\nexport enum Color { Red }\nexport const LIMIT = 1\n'
    )
    await write(
      'square.ts',
      "import React from 'react'\nimport { Shape } from './types'\nexport class Square implements Shape { area() { return 1 } }\n"
    )
    await write('view.ts', "import { useState } from 'react'\nexport const hook = useState\n")

    await page.goto(`/workspace/${testWorkspace.id}`)
    await page.getByTestId('toggle-left-panel').click()
    await importFolder(page, folder)

    const before = await positionsOf(page)
    const file = before[`file:${folder}/types.ts`]!
    for (const id of [
      'interface:types.ts:Shape',
      'enum:types.ts:Color',
      'variable:types.ts:LIMIT',
    ]) {
      const at = before[id.replace(':', `:${folder}/`)]
      expect(at, id).toBeDefined()
      // A plot with three things on it is 6 to 8 wide
      expect(Math.max(Math.abs(at!.x - file.x), Math.abs(at!.z - file.z)), id).toBeLessThan(4)
    }

    const { edges, react } = await page.evaluate(() => {
      const { graph } = window.__canvasStore!().parseResult!
      return {
        edges: graph.edges.map((e) => `${e.type} ${e.source} ${e.target}`),
        react: graph.nodes.filter((n) => n.type === 'module'),
      }
    })
    expect(react).toHaveLength(1)
    expect(react[0]).toMatchObject({
      id: 'external:react',
      metadata: { properties: { isExternal: true, packageVersion: '^19.0.0' } },
    })
    expect(edges.filter((edge) => edge.endsWith(' external:react')).sort()).toEqual([
      `imports file:${folder}/square.ts external:react`,
      `imports file:${folder}/view.ts external:react`,
    ])
    expect(edges).toContain(
      `implements class:${folder}/square.ts:Square interface:${folder}/types.ts:Shape`
    )
    const reach = (id: string, all: typeof before) => Math.hypot(all[id]!.x, all[id]!.z)
    const farthest = Math.max(
      ...Object.keys(before)
        .filter((id) => id !== 'external:react')
        .map((id) => reach(id, before))
    )
    expect(reach('external:react', before)).toBeGreaterThan(farthest)

    await write(
      'view.ts',
      "import { z } from 'zod'\nimport { useState } from 'react'\nexport const hook = useState\n"
    )
    await importFolder(page, folder)
    const after = await positionsOf(page)
    expect(after['external:zod']).toBeDefined()
    expect(after).toMatchObject(before)
  })
})
