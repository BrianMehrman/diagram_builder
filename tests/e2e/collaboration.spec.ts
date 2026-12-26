/**
 * Collaboration E2E Tests
 *
 * Priority: P1 - Live collaboration must work between two browsers
 * Coverage: two people join the same workspace session and see each other, one's camera
 * movement reaches the other, a refused user is told why, and leaving removes the avatar.
 *
 * The two people are `dev-user` and, with `?devUser=bob` in the address, `bob`. The API's
 * development login signs them in on the socket. Bob has to be a member of the workspace.
 */

import { test, expect } from '../support/fixtures'
import type { Browser, Page } from '@playwright/test'
import { createGraphNode } from '../support/factories'

const API_BASE_URL = process.env.API_BASE_URL ?? 'http://localhost:8741/api'

async function openAndJoin(browser: Browser, url: string): Promise<Page> {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto(url)
  await page.getByTestId('toggle-left-panel').click()
  await page.getByRole('button', { name: 'Join Session' }).click()
  await expect(page.getByTestId('collaboration-status')).toHaveAttribute('title', 'Connected')
  return page
}

const peers = (page: Page) =>
  page.evaluate(() => Object.keys(window.__collaborationStore?.().users ?? {}).sort())

test.describe('Collaboration @P1', () => {
  test.slow()

  test('[P1] two people see each other, movement arrives, and leaving removes the avatar', async ({
    browser,
    page,
    request,
    testWorkspace,
    mockGraph,
  }) => {
    const added = await request.post(`${API_BASE_URL}/workspaces/${testWorkspace.id}/members`, {
      data: { userId: 'bob', role: 'editor' },
    })
    expect(added.ok()).toBe(true)

    // dev-user has a city on screen
    await page.route(`**/api/workspaces/${testWorkspace.id}/codebases`, (route) =>
      route.fulfill({
        json: {
          count: 1,
          codebases: [
            {
              codebaseId: 'collab-codebase',
              workspaceId: testWorkspace.id,
              source: '/repos/collab',
              type: 'local',
              status: 'completed',
              repositoryId: 'collab-repo',
              importedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        },
      })
    )
    await mockGraph({
      nodes: [
        createGraphNode({ id: 'f1', path: 'src/a.ts' }),
        createGraphNode({ id: 'f2', path: 'src/b.ts' }),
      ],
    })
    await page.goto(`/workspace/${testWorkspace.id}`)
    await expect
      .poll(() => page.evaluate(() => window.__canvasStore?.().layoutPositions.size ?? 0), {
        timeout: 60_000,
      })
      .toBeGreaterThan(0)
    await page.getByTestId('toggle-left-panel').click()
    await page.getByRole('button', { name: 'Join Session' }).click()
    await expect(page.getByTestId('collaboration-status')).toHaveAttribute('title', 'Connected')

    // bob joins from a second browser
    const bob = await openAndJoin(browser, `/workspace/${testWorkspace.id}?devUser=bob`)

    // each sees the other
    await expect.poll(() => peers(page)).toEqual(['bob', 'dev-user'])
    await expect.poll(() => peers(bob)).toEqual(['bob', 'dev-user'])
    await expect(page.getByText('2 users in session')).toBeVisible()
    await expect(bob.getByText('2 users in session')).toBeVisible()

    // dev-user's camera movement reaches bob
    await page.evaluate(() => {
      window.__canvasStore!().setCamera({ position: { x: 41, y: 17, z: -23 } })
    })
    await expect
      .poll(() => bob.evaluate(() => window.__collaborationStore?.().users['dev-user']?.position))
      .toEqual({ x: 41, y: 17, z: -23 })

    // bob leaves: his avatar goes away
    await bob.getByRole('button', { name: 'Leave Session' }).click()
    await expect.poll(() => peers(page)).toEqual(['dev-user'])
    await expect(page.getByText('1 user in session')).toBeVisible()

    // bob rejoins
    await bob.getByRole('button', { name: 'Join Session' }).click()
    await expect.poll(() => peers(page)).toEqual(['bob', 'dev-user'])

    // closing bob's browser removes him too
    await bob.context().close()
    await expect.poll(() => peers(page)).toEqual(['dev-user'])
  })

  test('[P1] a user who is not a member is told why and is not in the session', async ({
    browser,
    testWorkspace,
  }) => {
    const mallory = await browser.newContext().then((context) => context.newPage())
    await mallory.goto(`/workspace/${testWorkspace.id}?devUser=mallory`)
    await mallory.getByTestId('toggle-left-panel').click()
    await mallory.getByRole('button', { name: 'Join Session' }).click()

    await expect(mallory.getByTestId('collaboration-error')).toContainText(
      'You do not have access to this workspace'
    )
    await expect(mallory.getByRole('button', { name: 'Join Session' })).toBeVisible()
    await mallory.context().close()
  })
})
