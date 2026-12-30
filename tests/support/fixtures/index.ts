/**
 * Test Fixtures for Diagram Builder
 *
 * This file exports a custom test instance with auto-cleanup fixtures.
 * Pattern: Pure function → fixture → mergeTests composition
 */
import { test as base } from '@playwright/test'
import { createGraph } from '../factories'
import type { GraphOverrides } from '../factories'
import type { IVMGraph } from '../../../packages/core/src/ivm/types'
import { buildParseResult } from '../../../packages/parser/src/ivm/build-parse-result'

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:8741/api'

/** Shape returned by POST /api/workspaces */
export interface Workspace {
  id: string
  name: string
  description: string
  ownerId: string
  repositories: unknown[]
  members: unknown[]
  settings: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

// Type definition for custom fixtures
type TestFixtures = {
  /**
   * Creates a real workspace via the API before each test and deletes it afterward.
   * Exposes the workspace object (id, name, etc.) for use in tests.
   */
  testWorkspace: Workspace

  /**
   * Mock graph data fixture
   * Intercepts /api/graph requests and returns mock data
   */
  mockGraph: (graph?: GraphOverrides) => Promise<IVMGraph>
}

/**
 * Extended test with custom fixtures
 *
 * Usage:
 *   import { test, expect } from '../support/fixtures';
 *
 *   test('my test', async ({ page, mockGraph }) => {
 *     const graph = await mockGraph({ metadata: { totalNodes: 50 } });
 *     await page.goto('/canvas');
 *     // ...
 *   });
 */
export const test = base.extend<TestFixtures>({
  /**
   * Real workspace created via API — cleaned up after each test
   */
  testWorkspace: async ({ request }, use) => {
    const response = await request.post(`${API_BASE_URL}/workspaces`, {
      data: { name: `E2E Test ${Date.now()}` },
    })

    if (!response.ok()) {
      throw new Error(
        `Failed to create test workspace: ${response.status()} ${await response.text()}`
      )
    }

    const workspace = (await response.json()) as Workspace
    await use(workspace)

    // Cleanup: delete workspace (ignore errors — best effort)
    await request.delete(`${API_BASE_URL}/workspaces/${workspace.id}`).catch(() => {})
  },

  /**
   * Mock graph data - intercepts graph API calls
   */
  mockGraph: async ({ page }, use) => {
    const setupMock = async (overrides: GraphOverrides = {}) => {
      const graph = createGraph(10, 5, overrides)

      // Network-first: Intercept BEFORE navigation
      await page.route('**/api/graph/**', (route) =>
        route.fulfill({
          json: route.request().url().endsWith('/parse-result') ? buildParseResult(graph) : graph,
        })
      )

      return graph
    }

    await use(setupMock)

    // Cleanup: Unroute all
    await page.unrouteAll()
  },
})

export { expect } from '@playwright/test'
