/**
 * City Console E2E Tests
 *
 * Priority: P2 - Warnings in the console hide real problems
 * Coverage: Loading a city with files, classes, functions, signs and buildings logs no React
 * key warnings
 */

import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'

test.describe('City console @P2', () => {
  test.slow()

  test('[P2] should load a city with signs and buildings without key warnings', async ({
    page,
    testWorkspace,
    mockGraph,
  }) => {
    const messages: { type: string; text: string }[] = []
    page.on('console', (message) => {
      if (['error', 'warning'].includes(message.type())) {
        messages.push({ type: message.type(), text: message.text() })
      }
    })

    const nodes = [
      createGraphNode({ id: 'top', path: 'index.ts' }),
      ...Array.from({ length: 4 }, (_, i) =>
        createGraphNode({ id: `file-${i}`, path: `src/area-${i % 2}/file-${i}.ts` })
      ),
      ...Array.from({ length: 4 }, (_, i) =>
        createGraphNode({
          id: `class-${i}`,
          type: 'class',
          parentId: `file-${i}`,
          path: `src/area-${i % 2}/file-${i}.ts`,
        })
      ),
      ...Array.from({ length: 4 }, (_, i) =>
        createGraphNode({
          id: `function-${i}`,
          type: i % 2 ? 'function' : 'interface',
          parentId: `file-${i}`,
          path: `src/area-${i % 2}/file-${i}.ts`,
        })
      ),
    ]
    await page.route(`**/api/workspaces/${testWorkspace.id}/codebases`, (route) =>
      route.fulfill({
        json: {
          count: 1,
          codebases: [
            {
              codebaseId: 'console-codebase',
              workspaceId: testWorkspace.id,
              source: '/repos/console',
              type: 'local',
              status: 'completed',
              repositoryId: 'console-repo',
              importedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        },
      })
    )
    await mockGraph({ nodes })
    await page.goto(`/workspace/${testWorkspace.id}`)
    await expect
      .poll(() => page.evaluate(() => window.__canvasStore?.().layoutPositions.size ?? 0), {
        timeout: 60_000,
      })
      .toBeGreaterThan(0)

    // Close enough for buildings and signs, then wait for them to be drawn
    await page.evaluate(() => {
      const store = window.__canvasStore!()
      const { x, z } = store.layoutPositions.get('class-0')!
      store.setCamera({ position: { x, y: 12, z: z + 1 }, target: { x, y: 0, z } })
    })
    await page.waitForTimeout(3000)

    const keyWarnings = messages.filter((m) => /\bkey\b/i.test(m.text))
    expect(keyWarnings).toEqual([])
    // Anything else is left in the test output to be looked at
    test.info().annotations.push({
      type: 'console',
      description: JSON.stringify(messages.map((m) => `${m.type}: ${m.text.slice(0, 160)}`)),
    })
  })
})
