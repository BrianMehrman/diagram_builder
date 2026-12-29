/**
 * Files with thousands of things (story 14-15)
 *
 * Priority: P1 - One generated file must not make the city unreadable or slow
 * Coverage: a class with 1,000 methods draws at most 100 rooms or clusters of leaves, so the draw
 * calls near it stay bounded, and the constants of a file with hundreds of them stand apart. In both
 * skins. The unit tests cover larger numbers.
 */

import { test, expect } from '../support/fixtures'
import { createGraphNode } from '../support/factories'

/** Enough to break the limits by far, and few enough for software rendering in a busy CI */
const METHODS = 1000
const CONSTANTS = 400

const child = (id: string, type: 'class' | 'method' | 'variable', parentId: string, path: string) =>
  createGraphNode({ id, type, parentId, path, label: id })
const files = ['generated', 'table', 'small'].map((name) =>
  createGraphNode({ id: `file-${name}`, path: `src/${name}.ts` })
)
const holder = child('Huge', 'class', 'file-generated', 'src/generated.ts')
const nodes = [
  ...files,
  { ...holder, metadata: { ...holder.metadata, properties: { methodCount: METHODS } } },
  ...Array.from({ length: METHODS }, (_, i) => {
    const node = child(`Huge.m${i}`, 'method', 'Huge', 'src/generated.ts')
    return { ...node, metadata: { ...node.metadata, properties: { visibility: 'public' } } }
  }),
  ...Array.from({ length: CONSTANTS }, (_, i) =>
    child(`C${String(i).padStart(4, '0')}`, 'variable', 'file-table', 'src/table.ts')
  ),
]

test.describe('Files with thousands of things @P1', () => {
  for (const skin of ['architect', 'gardener'] as const) {
    test(`[P1] should stay readable and bounded (${skin})`, async ({
      page,
      testWorkspace,
      mockGraph,
    }, testInfo) => {
      test.slow()
      await page.route(`**/api/workspaces/${testWorkspace.id}/codebases`, (route) =>
        route.fulfill({
          json: {
            count: 1,
            codebases: [
              {
                codebaseId: 'huge',
                workspaceId: testWorkspace.id,
                source: '/repos/huge',
                type: 'local',
                status: 'completed',
                repositoryId: 'huge-repo',
                importedAt: '2026-01-01T00:00:00.000Z',
              },
            ],
          },
        })
      )
      await mockGraph({ nodes })
      await page.goto(`/workspace/${testWorkspace.id}?skin=${skin}`)
      const drawCalls = async () => Number(await page.getByTestId('draw-calls-value').textContent())
      const picture = async (name: string) => {
        await page.waitForTimeout(3000) // labels load, then the counter updates once a second
        await testInfo.attach(`${name}-${skin}`, {
          body: await page.screenshot(),
          contentType: 'image/png',
        })
        const calls = await drawCalls()
        testInfo.annotations.push({ type: 'draw calls', description: `${name}: ${calls}` })
        return calls
      }
      await expect.poll(drawCalls, { timeout: 60_000 }).toBeGreaterThan(0)

      // The constants stand apart: the nearest two of one row are a cell of 2.5 from each other
      const gap = await page.evaluate(() => {
        const { layoutPositions } = window.__canvasStore!()
        const [a, b] = [layoutPositions.get('C0000')!, layoutPositions.get('C0001')!]
        return Math.hypot(a.x - b.x, a.z - b.z)
      })
      expect(gap).toBeCloseTo(2.5, 1)
      await page.evaluate(() => {
        const store = window.__canvasStore!()
        const { x, z } = store.layoutPositions.get('file-table')!
        store.setCamera({ position: { x, y: 30, z: z + 60 }, target: { x, y: 0, z } })
      })
      await picture('constants')

      // In front of the class, near its lowest floors
      await page.evaluate(() => {
        const store = window.__canvasStore!()
        const { min, max } = store.envelopes.byId.get('Huge')!
        const x = (min.x + max.x) / 2
        const y = store.activeSkin === 'gardener' ? (max.y - min.y) * 0.38 : 200
        store.setCamera({ position: { x, y, z: max.z + 3 }, target: { x, y, z: min.z } })
      })
      await expect
        .poll(() => page.evaluate(() => window.__membraneStore?.().fades.has('Huge')))
        .toBe(true)
      await picture('methods')

      // Looking up along the class, with every room or cluster above the camera in view
      await page.evaluate(() => {
        const store = window.__canvasStore!()
        const { min, max } = store.envelopes.byId.get('Huge')!
        const x = (min.x + max.x) / 2
        const y = store.activeSkin === 'gardener' ? (max.y - min.y) * 0.34 : 1
        store.setCamera({ position: { x, y, z: max.z + 4 }, target: { x, y: y + 60, z: min.z } })
      })
      // About 4 for each of the 100; without the limit there are thousands
      expect(await picture('all methods')).toBeLessThan(700)
    })
  }
})
