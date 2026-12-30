/**
 * Journey 2: share a viewpoint with someone who is not signed in
 *
 * The development server signs everyone in. This switches that off for the visitor (see
 * DEV_AUTH_OFF_KEY in shared/api/auth.ts), so the guard, the login form and the API run for real.
 */

import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'
import { cityIsThere, showImported } from '../support/helpers/city'

// The API's built-in test user (development only)
const EMAIL = process.env.TEST_USER_EMAIL || 'test@example.com'
const PASSWORD = process.env.TEST_USER_PASSWORD || 'testpassword123'

test('a copied link opens at the shared camera, after signing in', async ({
  page,
  testWorkspace,
  mockGraph,
}) => {
  await showImported(page, testWorkspace.id)
  // The visitor is another user, who is not a member: only the workspace itself is mocked
  await page.route(`**/api/workspaces/${testWorkspace.id}`, (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: testWorkspace }) : route.fallback()
  )
  await mockGraph({
    nodes: Array.from({ length: 6 }, (_, i) =>
      createGraphNode({ id: `file-${i}`, path: `src/area-${i % 2}/file-${i}.ts` })
    ),
  })

  let link = ''
  await test.step('make a viewpoint and copy its link', async () => {
    await page.goto(`/workspace/${testWorkspace.id}`)
    await cityIsThere(page)
    await page.evaluate(() => {
      navigator.clipboard.writeText = (text) => {
        document.body.dataset.copied = text
        return Promise.resolve()
      }
      // A place that the city does not choose by itself
      window.__canvasStore!().setCamera({
        position: { x: 77, y: 33, z: 55 },
        target: { x: 1, y: 2, z: 3 },
      })
    })
    await page.getByTestId('toggle-right-panel').click()
    const panel = page.getByTestId('viewpoint-panel')
    await panel.getByRole('button', { name: '+ New' }).click()
    // A name with characters btoa cannot encode
    await panel.getByLabel('Name *').fill('日本語 🏙️ view')
    await panel.getByRole('button', { name: 'Create' }).click()
    await page.getByTitle('Share viewpoint').click()
    link = (await page.locator('body').getAttribute('data-copied'))!
    expect(link).toContain('?viewpoint=')
  })

  await test.step('a signed-out visitor is asked to sign in', async () => {
    await page.evaluate(() => localStorage.clear())
    await page.addInitScript(() => sessionStorage.setItem('diagram-builder:dev-auth', 'off'))
    await page.goto(link)
    await expect(page).toHaveURL(/\/login\?redirect=/)
    await page.getByLabel(/email/i).fill(EMAIL)
    await page.getByLabel(/password/i).fill(PASSWORD)
    await page.getByRole('button', { name: /^sign in$/i }).click()
  })

  await test.step('and lands on the shared camera', async () => {
    await expect(page).toHaveURL(new RegExp(`/workspace/${testWorkspace.id}\\?viewpoint=`))
    await expect(page.getByTestId('toast-viewport').getByText('Viewpoint opened')).toBeVisible()
    await cityIsThere(page)
    // The city frames itself once it is laid out; the shared camera must survive that
    await page.waitForTimeout(1000)
    const { position, target } = await page.evaluate(() => window.__canvasStore!().camera)
    // The orbit controls write the position back with tiny rounding errors
    expect(position.x).toBeCloseTo(77, 3)
    expect(position.y).toBeCloseTo(33, 3)
    expect(position.z).toBeCloseTo(55, 3)
    expect(target).toEqual({ x: 1, y: 2, z: 3 })
  })
})
