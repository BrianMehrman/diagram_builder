/**
 * Viewpoint Management E2E Tests
 *
 * Priority: P1 - Critical feature
 * Coverage: Create, list and share viewpoints (kept in the browser, not the API)
 */

import type { Page } from '@playwright/test'
import { test, expect } from '../support/fixtures'

const createViewpoint = async (page: Page, name: string) => {
  const panel = page.getByTestId('viewpoint-panel')
  await panel.getByRole('button', { name: '+ New' }).click()
  await panel.getByLabel('Name *').fill(name)
  await panel.getByRole('button', { name: 'Create' }).click()
}

test.describe('Viewpoint Management @P1', () => {
  test.beforeEach(async ({ page, testWorkspace }) => {
    await page.goto(`/workspace/${testWorkspace.id}`)
    await page.getByTestId('toggle-right-panel').click()
    await expect(page.getByTestId('viewpoint-panel')).toBeVisible()
  })

  test('[P1] should start with no viewpoints', async ({ page }) => {
    await expect(page.getByText('No saved viewpoints yet')).toBeVisible()
  })

  test('[P1] should open the form with one click', async ({ page }) => {
    const panel = page.getByTestId('viewpoint-panel')

    await panel.getByRole('button', { name: '+ New' }).click()

    await expect(panel.getByLabel('Name *')).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Create' })).toBeDisabled()
  })

  test('[P1] should list saved viewpoints', async ({ page }) => {
    await createViewpoint(page, 'Main Architecture')
    await createViewpoint(page, 'Authentication Flow')

    const panel = page.getByTestId('viewpoint-panel')
    await expect(panel.getByText('Main Architecture')).toBeVisible()
    await expect(panel.getByText('Authentication Flow')).toBeVisible()
  })

  test('[P2] should copy a link when sharing a viewpoint', async ({ page }) => {
    // Record the link instead of using the system clipboard, which parallel tests share
    await page.evaluate(() => {
      navigator.clipboard.writeText = (text) => {
        document.body.dataset.copied = text
        return Promise.resolve()
      }
    })
    await createViewpoint(page, 'Shared Architecture')

    await page.getByTitle('Share viewpoint').click()

    await expect(page.getByText('Link Copied', { exact: true })).toBeVisible()
    await expect(page.locator('body')).toHaveAttribute('data-copied', /\?viewpoint=/)
  })
})
