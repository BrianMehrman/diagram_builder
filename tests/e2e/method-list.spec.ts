/**
 * The method list of a class (story 14-1)
 *
 * Priority: P1 - The details come from the parser, through the database and the API, to the panel
 * Coverage: with a real import, a selected class lists its methods with parameters, return types
 * and tags, in the colors of the palette, and the list is the same in both skins. A selected
 * method shows its signature, and a selected file its metrics. A method and a class list their
 * calls, which can be followed.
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

    // The signature of a method (story 14-2): below the Type row, so in view without scrolling
    const selectMethod = (label: string) =>
      page.evaluate((wanted) => {
        const store = window.__canvasStore!()
        const node = store.parseResult!.graph.nodes.find(
          (n) => n.type === 'method' && n.metadata.label === wanted
        )
        store.selectNode(node!.id)
      }, label)
    await selectMethod('Invoice.tax')
    const signature = page.getByTestId('method-signature')
    await expect(signature).toBeInViewport()
    await expect(signature).toContainText('tax()')
    await expect(signature).toContainText('→ number')
    await expect(signature.getByTitle('protected')).toBeVisible()
    await selectMethod('Invoice.addLine')
    await expect(signature).toContainText('addLine (1 param)')
    await expect(signature).toContainText('→ void')
    await expect(signature.getByTitle('public')).toBeVisible()
    await expect(page.getByTestId('node-details').getByText('Parent class')).toBeVisible()
    await page.getByRole('button', { name: 'Go to parent class Invoice' }).click()
    await expect(page.getByRole('list', { name: 'Methods (9)' })).toBeVisible()
    await expect(page.getByTestId('method-signature')).toHaveCount(0)
    await expect(list.getByRole('listitem').first()).toBeInViewport()

    // The calls (story 14-5): badge() makes a Circle; the class shows it as a call of its method
    const calls = page.getByTestId('call-relationships')
    await expect(calls.getByRole('button', { name: /^badge calls Circle/ }).first()).toBeVisible()
    await selectMethod('Invoice.badge')
    await calls
      .getByRole('button', { name: /^Circle$/ })
      .first()
      .click()
    await expect(page.getByTestId('node-details').getByRole('heading', { level: 3 })).toHaveText(
      'Circle'
    )
    await calls
      .getByRole('button', { name: /Invoice\.badge/ })
      .first()
      .click()
    await expect(page.getByTestId('method-signature')).toContainText('badge()')
    await page.getByRole('button', { name: 'Go to parent class Invoice' }).click()

    const inCity = await list.innerText()
    await page.keyboard.press('s')
    await expect(page).toHaveURL(/skin=gardener/)
    expect(await list.innerText()).toBe(inCity)

    // The metrics of a file (story 14-3): below the Type row, so in view without scrolling
    await page.evaluate(() => {
      const store = window.__canvasStore!()
      const file = store.parseResult!.graph.nodes.find(
        (node) => node.type === 'file' && node.metadata.label === 'Invoice.ts'
      )
      store.selectNode(file!.id)
    })
    const metrics = page.getByTestId('file-metrics')
    await expect(metrics).toBeInViewport()
    const valueOf = (term: string) =>
      metrics.getByRole('term').filter({ hasText: term }).locator('xpath=following-sibling::dd[1]')
    await expect(valueOf('Classes')).toHaveText('1')
    await expect(valueOf('LOC')).toContainText(/low|medium|high/)
    await expect(valueOf('Path')).toBeVisible()
    await expect(page.getByTestId('method-list')).toHaveCount(0)
  })
})
