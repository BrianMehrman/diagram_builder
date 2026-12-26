/**
 * Import Progress E2E Tests
 *
 * Priority: P1 - Users must see that an import is running
 * Coverage: The codebase list shows the stage and percentage of a processing import,
 * follows it between polls, and drops the bar when the import completes
 */

import { test, expect } from '../support/fixtures'

test.describe('Import progress @P1', () => {
  test('[P1] should show the stage and percentage while an import runs', async ({
    page,
    testWorkspace,
  }) => {
    const codebase = (status: string, progress?: object) => ({
      codebaseId: 'running-codebase',
      workspaceId: testWorkspace.id,
      source: '/repos/running',
      type: 'local',
      status,
      importedAt: '2026-01-01T00:00:00.000Z',
      ...(progress && { progress }),
      ...(status === 'completed' && { repositoryId: 'running-repo' }),
    })
    // The page also reads the list on its own, so the answer depends on time, not on a count of
    // requests: the import is at 30% for 6 seconds, then at 85% for 6 seconds, then completed
    const startedAt = Date.now()
    const answerAt = (elapsed: number) =>
      elapsed < 6_000
        ? codebase('processing', {
            percentage: 30,
            stage: 'parsing',
            message: 'Parsing repository...',
          })
        : elapsed < 12_000
          ? codebase('processing', {
              percentage: 85,
              stage: 'storing',
              message: 'Storing nodes',
              filesProcessed: 12,
              totalFiles: 40,
            })
          : codebase('completed')
    await page.route(`**/api/workspaces/${testWorkspace.id}/codebases`, (route) =>
      route.fulfill({
        json: { count: 1, codebases: [answerAt(Date.now() - startedAt)] },
      })
    )

    await page.goto(`/workspace/${testWorkspace.id}`)
    await page.getByTestId('toggle-left-panel').click()
    const panel = page.getByTestId('left-panel')

    await expect(panel.getByText('Parsing repository...')).toBeVisible()
    await expect(panel.getByText('parsing', { exact: true })).toBeVisible()
    await expect(panel.getByText('30%')).toBeVisible()
    await expect(panel.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '30')

    // The list is polled every 2 seconds
    await expect(panel.getByText('85%')).toBeVisible({ timeout: 10_000 })
    await expect(panel.getByText('storing', { exact: true })).toBeVisible()
    await expect(panel.getByText('12 / 40 files')).toBeVisible()
    await expect(panel.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '85')

    await expect(panel.getByRole('progressbar')).toHaveCount(0, { timeout: 10_000 })
    await expect(panel.getByText('running')).toBeVisible()
  })
})
