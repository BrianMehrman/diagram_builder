/**
 * Viewpoint Management E2E Tests
 *
 * Priority: P1 - Critical feature
 * Coverage: Create, list and share viewpoints (kept in the browser, not the API)
 */

import type { Page } from '@playwright/test'
import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'

const createViewpoint = async (page: Page, name: string) => {
  const panel = page.getByTestId('viewpoint-panel')
  await panel.getByRole('button', { name: '+ New' }).click()
  await panel.getByLabel('Name *').fill(name)
  await panel.getByRole('button', { name: 'Create' }).click()
}

/** Open the workspace with a small mocked codebase, so the canvas and its store exist */
const showSmallCity = async (
  page: Page,
  workspaceId: string,
  mockGraph: (graph: { nodes: ReturnType<typeof createGraphNode>[] }) => Promise<unknown>
) => {
  await page.route(`**/api/workspaces/${workspaceId}/codebases`, (route) =>
    route.fulfill({
      json: {
        count: 1,
        codebases: [
          {
            codebaseId: 'shared-codebase',
            workspaceId,
            source: '/repos/shared',
            type: 'local',
            status: 'completed',
            repositoryId: 'shared-repo',
            importedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    })
  )
  await mockGraph({
    nodes: Array.from({ length: 6 }, (_, i) =>
      createGraphNode({ id: `file-${i}`, path: `src/area-${i % 2}/file-${i}.ts` })
    ),
  })
  await page.goto(`/workspace/${workspaceId}`)
  await expect
    .poll(() => page.evaluate(() => window.__canvasStore?.().layoutPositions.size ?? 0), {
      timeout: 60_000,
    })
    .toBeGreaterThan(0)
  await page.getByTestId('toggle-right-panel').click()
  await expect(page.getByTestId('viewpoint-panel')).toBeVisible()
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

  test('[P1] should open a copied link at the shared camera', async ({
    page,
    testWorkspace,
    mockGraph,
  }) => {
    await showSmallCity(page, testWorkspace.id, mockGraph)
    await page.evaluate(() => {
      navigator.clipboard.writeText = (text) => {
        document.body.dataset.copied = text
        return Promise.resolve()
      }
    })
    // Move the camera to a known place, so the link carries something the city does not choose
    await page.evaluate(() =>
      window.__canvasStore!().setCamera({
        position: { x: 77, y: 33, z: 55 },
        target: { x: 1, y: 2, z: 3 },
      })
    )
    // A name with characters btoa cannot encode
    await createViewpoint(page, '日本語 🏙️ view')
    await page.getByTitle('Share viewpoint').click()
    const link = (await page.locator('body').getAttribute('data-copied'))!
    expect(link).toContain('?viewpoint=')

    await page.goto(link)

    await expect(page.getByTestId('toast-viewport').getByText('Viewpoint opened')).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => window.__canvasStore?.().layoutPositions.size ?? 0), {
        timeout: 60_000,
      })
      .toBeGreaterThan(0)
    // The city frames itself once it is laid out; the shared camera must survive that
    await page.waitForTimeout(1500)
    const camera = await page.evaluate(() => window.__canvasStore!().camera)
    // The orbit controls write the position back with tiny rounding errors
    expect(camera.position.x).toBeCloseTo(77, 3)
    expect(camera.position.y).toBeCloseTo(33, 3)
    expect(camera.position.z).toBeCloseTo(55, 3)
    expect(camera.target).toEqual({ x: 1, y: 2, z: 3 })
  })

  test('[P1] should still open a link copied in the old format', async ({
    page,
    testWorkspace,
    mockGraph,
  }) => {
    await showSmallCity(page, testWorkspace.id, mockGraph)
    // btoa of the whole viewpoint, as links were copied before 12.5-17
    const param = await page.evaluate(() =>
      btoa(
        JSON.stringify({
          id: 'viewpoint-1',
          name: 'Old link',
          cameraPosition: { x: 123, y: 45, z: 67 },
          cameraTarget: { x: 8, y: 9, z: 10 },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        })
      )
    )

    await page.goto(`/workspace/${testWorkspace.id}?viewpoint=${param.replace(/=+$/, '')}`)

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

  test('[P1] should show an error for a damaged link and still load the page', async ({
    page,
    testWorkspace,
  }) => {
    await page.goto(`/workspace/${testWorkspace.id}?viewpoint=this-is-not-a-viewpoint`)

    await expect(page.getByTestId('toast-viewport').getByText('Link not opened')).toBeVisible()
    // The error toast covers the toolbar until it closes, so check the page is there, not click it
    await expect(page.getByTestId('toggle-right-panel')).toBeAttached()
  })
})
