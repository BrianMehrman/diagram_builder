/**
 * U Key E2E Tests
 *
 * Priority: P1 - The key must do what its message says
 * Coverage: U draws the underground pipes and removes them again. It used to announce
 * "Underground mode ON" without drawing anything.
 */

import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'

// Two folders: imports inside one folder are not drawn
const files = ['api', 'web'].flatMap((folder) =>
  Array.from({ length: 3 }, (_, i) =>
    createGraphNode({ id: `${folder}-${i}`, path: `src/${folder}/${folder}-${i}.ts` })
  )
)
const edges = [0, 1, 2].map((i) => ({
  source: `web-${i}`,
  target: `api-${i}`,
  type: 'imports' as const,
  metadata: {},
}))

test.describe('U key @P1', () => {
  test('[P1] should draw the underground pipes and remove them again', async ({
    page,
    testWorkspace,
    mockGraph,
  }) => {
    await page.route(`**/api/workspaces/${testWorkspace.id}/codebases`, (route) =>
      route.fulfill({
        json: {
          count: 1,
          codebases: [
            {
              codebaseId: 'two-folders',
              workspaceId: testWorkspace.id,
              source: '/repos/two-folders',
              type: 'local',
              status: 'completed',
              repositoryId: 'two-folders-repo',
              importedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        },
      })
    )
    await mockGraph({ nodes: files, edges })
    await page.goto(`/workspace/${testWorkspace.id}`)

    const drawCalls = async () => Number(await page.getByTestId('draw-calls-value').textContent())
    await expect.poll(drawCalls, { timeout: 45_000 }).toBeGreaterThan(0)
    await page.waitForTimeout(3000) // the counter updates once a second
    const before = await drawCalls()

    await page.keyboard.press('u')
    await expect(page.getByText('Underground pipes ON', { exact: true })).toBeVisible()
    // All pipes of one type are drawn together: once the pipes, once the arrowheads
    await expect.poll(drawCalls).toBe(before + 2)

    await page.keyboard.press('u')
    await expect(page.getByText('Underground pipes OFF', { exact: true })).toBeVisible()
    await expect.poll(drawCalls).toBe(before)
  })
})
