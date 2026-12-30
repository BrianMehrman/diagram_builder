import { expect, type Page } from '@playwright/test'

/** Answers the list of codebases with one that is imported; the graph comes from `mockGraph` */
export const showImported = (page: Page, workspaceId: string) =>
  page.route(`**/api/workspaces/${workspaceId}/codebases`, (route) =>
    route.fulfill({
      json: {
        count: 1,
        codebases: [
          {
            codebaseId: 'codebase',
            workspaceId,
            source: '/repos/mocked',
            type: 'local',
            status: 'completed',
            repositoryId: 'repository',
            importedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    })
  )

/** Waits until the city is laid out */
export const cityIsThere = (page: Page) =>
  expect
    .poll(() => page.evaluate(() => window.__canvasStore?.().layoutPositions.size ?? 0), {
      timeout: 45_000,
    })
    .toBeGreaterThan(0)
