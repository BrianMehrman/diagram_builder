/**
 * The method list of a class (story 14-1)
 *
 * Priority: P1 - The details come from the parser, through the database and the API, to the panel
 * Coverage: with a real import, a selected class lists its methods with parameters, return types
 * and tags, in the colors of the palette, and the list is the same in both skins.
 */

import path from 'node:path'
import { test, expect } from '../support/fixtures'

const REPOSITORY = path.resolve('tests/fixtures/repositories/interiors-ts-repo')

test.describe('Method list @P1', () => {
  test('[P1] should list the methods of a class from a real import, in both skins', async ({
    page,
    testWorkspace,
  }) => {
    test.setTimeout(120_000)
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
    await page.getByTestId('toggle-left-panel').click()

    await page.evaluate(() => {
      const store = window.__canvasStore!()
      const invoice = store.parseResult!.graph.nodes.find(
        (node) => node.type === 'class' && node.metadata.label === 'Invoice'
      )
      store.selectNode(invoice!.id)
    })

    const list = page.getByRole('list', { name: 'Methods (9)' })
    const row = (name: string) => list.getByRole('listitem').filter({ hasText: name })
    await expect(list.getByRole('listitem')).toHaveCount(9)
    // Without scrolling the panel
    await expect(list.getByRole('listitem').first()).toBeInViewport()
    await expect(row('addLine')).toContainText('(1 param)')
    await expect(row('addLine')).toContainText('→ void')
    await expect(row('total')).toContainText('→ number')
    await expect(row('total')).not.toContainText('param')
    await expect(row('constructor')).toContainText('ctor')
    await expect(row('empty')).toContainText('static')

    const dotOf = (name: string) => row(name).getByTestId('method-dot')
    await expect(dotOf('total')).toHaveCSS('background-color', 'rgb(96, 165, 250)')
    await expect(dotOf('tax')).toHaveCSS('background-color', 'rgb(245, 158, 11)')
    await expect(dotOf('round')).toHaveCSS('background-color', 'rgb(107, 114, 128)')
    await expect(dotOf('empty')).toHaveCSS('background-color', 'rgb(167, 139, 250)')

    const inCity = await list.innerText()
    await page.keyboard.press('s')
    await expect(page).toHaveURL(/skin=gardener/)
    expect(await list.innerText()).toBe(inCity)
  })
})
