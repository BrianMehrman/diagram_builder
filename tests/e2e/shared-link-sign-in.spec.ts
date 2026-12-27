/**
 * Shared link through sign-in E2E Tests
 *
 * Priority: P1 - A shared link must work for someone who is not signed in
 * Coverage: a signed-out visitor opens a link, signs in, and lands on the link with its viewpoint
 *
 * The development server signs everyone in automatically, which would hide the problem. These
 * tests switch that off for their tab (see DEV_AUTH_OFF_KEY in shared/api/auth.ts), so the
 * route guard and the login form run as they do in a production build.
 */

import type { Page } from '@playwright/test'
import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'

// The API's built-in test user (development only)
const EMAIL = process.env.TEST_USER_EMAIL || 'test@example.com'
const PASSWORD = process.env.TEST_USER_PASSWORD || 'testpassword123'

const signedOut = (page: Page) =>
  page.addInitScript(() => window.sessionStorage.setItem('diagram-builder:dev-auth', 'off'))

const signIn = async (page: Page) => {
  await page.getByLabel(/email/i).fill(EMAIL)
  await page.getByLabel(/password/i).fill(PASSWORD)
  await page.getByRole('button', { name: /^sign in$/i }).click()
}

test.describe('Shared link through sign-in @P1', () => {
  test('[P1] should open the shared viewpoint after a signed-out visitor signs in', async ({
    page,
    testWorkspace,
    mockGraph,
  }) => {
    await signedOut(page)
    await page.route(`**/api/workspaces/${testWorkspace.id}`, (route) =>
      route.request().method() === 'GET' ? route.fulfill({ json: testWorkspace }) : route.fallback()
    )
    await page.route(`**/api/workspaces/${testWorkspace.id}/codebases`, (route) =>
      route.fulfill({
        json: {
          count: 1,
          codebases: [
            {
              codebaseId: 'c1',
              workspaceId: testWorkspace.id,
              source: '/repos/c1',
              type: 'local',
              status: 'completed',
              repositoryId: 'repo-1',
              importedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        },
      })
    )
    await mockGraph({
      nodes: [createGraphNode({ id: 'file-1', path: 'src/a.ts' })],
    })
    const param = Buffer.from(
      JSON.stringify({
        id: 'viewpoint-1',
        name: 'From a colleague',
        cameraPosition: { x: 123, y: 45, z: 67 },
        cameraTarget: { x: 8, y: 9, z: 10 },
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      })
    )
      .toString('base64')
      .replace(/=+$/, '')
    const link = `/workspace/${testWorkspace.id}?viewpoint=${param}`

    await page.goto(link)

    // Not signed in: the guard sends the visitor to the login page
    await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible()
    await expect(page).toHaveURL(/\/login\?redirect=/)

    await signIn(page)

    await expect(page).toHaveURL(new RegExp(`/workspace/${testWorkspace.id}\\?viewpoint=`))
    await expect(page.getByTestId('toast-viewport').getByText('Viewpoint opened')).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => window.__canvasStore?.().layoutPositions.size ?? 0), {
        timeout: 60_000,
      })
      .toBeGreaterThan(0)
    await page.waitForTimeout(1500)
    const { position } = await page.evaluate(() => window.__canvasStore!().camera)
    expect(position.x).toBeCloseTo(123, 3)
    expect(position.y).toBeCloseTo(45, 3)
    expect(position.z).toBeCloseTo(67, 3)
  })

  test('[P1] should not follow a redirect to another site after signing in', async ({ page }) => {
    await signedOut(page)

    await page.goto('/login?redirect=//example.org/phish')
    await signIn(page)

    // Back in the app, at the start page
    await expect(page).toHaveURL(/localhost|127\.0\.0\.1/)
    await expect(page).not.toHaveURL(/example\.org/)
    await expect(page).not.toHaveURL(/\/login/)
  })
})
