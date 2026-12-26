/**
 * Measure how fast a workspace loads and draws.
 *
 *   npm run perf -- <workspaceId> [city|basic3d] [--min-fps=60]
 *
 * With --min-fps, exits with an error when any measurement after loading is slower.
 *
 * Needs the API and UI running (./scripts/init.sh). BASE_URL picks another UI copy. Opens the workspace in a separate
 * browser window using the real graphics card; it only reads data.
 */
/* global window, console, process, WebGL2RenderingContext, PerformanceObserver, requestAnimationFrame */
import { chromium } from '@playwright/test'

const args = process.argv.slice(2)
const [workspaceId, layout = 'city'] = args.filter((arg) => !arg.startsWith('--'))
const minFps = Number(args.find((arg) => arg.startsWith('--min-fps='))?.split('=')[1] ?? 0)
const tooSlow = []
// The UI to measure. Set BASE_URL to measure a copy other than the default one.
const uiUrl = (process.env.BASE_URL || 'http://localhost:8742').replace(/\/$/, '')
if (!workspaceId) {
  console.error('Usage: npm run perf -- <workspaceId> [city|basic3d] [--min-fps=60]')
  process.exit(1)
}

const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'],
})

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await page.addInitScript(() => {
    const stats = (window.__perf = { draws: 0, frames: 0, longTasks: [] })
    for (const name of [
      'drawElements',
      'drawArrays',
      'drawElementsInstanced',
      'drawArraysInstanced',
    ]) {
      const original = WebGL2RenderingContext.prototype[name]
      WebGL2RenderingContext.prototype[name] = function (...args) {
        stats.draws++
        return original.apply(this, args)
      }
    }
    const countFrame = () => {
      stats.frames++
      requestAnimationFrame(countFrame)
    }
    requestAnimationFrame(countFrame)
    new PerformanceObserver((list) =>
      list.getEntries().forEach((entry) => stats.longTasks.push(entry.duration))
    ).observe({ entryTypes: ['longtask'] })
  })

  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Profiler.enable')

  /** Print where CPU time went: single functions, then app functions including what they call */
  const report = ({ nodes, samples, timeDeltas }) => {
    const byId = new Map(nodes.map((node) => [node.id, node.callFrame]))
    const parent = new Map(
      nodes.flatMap((node) => (node.children ?? []).map((child) => [child, node.id]))
    )
    const self = new Map()
    const app = new Map()
    const add = (map, { functionName, url, lineNumber }, ms) => {
      const file = url.split('/').pop().split('?')[0]
      const key = `${functionName || '(anonymous)'} ${file}:${lineNumber + 1}`
      map.set(key, (map.get(key) ?? 0) + ms)
    }
    samples.forEach((id, i) => {
      const ms = timeDeltas[i] / 1000
      add(self, byId.get(id), ms)
      const seen = new Set()
      for (let x = id; x; x = parent.get(x)) {
        const frame = byId.get(x)
        const key = `${frame.url}:${frame.lineNumber}`
        if (!/\.tsx?(\?|$)/.test(frame.url) || seen.has(key)) continue
        seen.add(key)
        add(app, frame, ms)
      }
    })
    for (const [title, map] of [
      ['busiest functions', self],
      ['app code, including calls', app],
    ]) {
      console.log(`  ${title}:`)
      ;[...map]
        .filter(([key]) => !key.startsWith('(idle)'))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .forEach(([key, ms]) => console.log(`  ${ms.toFixed(0).padStart(7)} ms  ${key}`))
    }
  }

  const measure = async (name, action) => {
    // Before the first page loads there are no counters to reset
    await page.evaluate(
      () => window.__perf && Object.assign(window.__perf, { draws: 0, frames: 0, longTasks: [] })
    )
    const start = Date.now()
    await cdp.send('Profiler.start')
    await action()
    const { profile } = await cdp.send('Profiler.stop')
    const seconds = (Date.now() - start) / 1000
    const { draws, frames, longTasks } = await page.evaluate(() => window.__perf)
    console.log(
      `\n${name}: ${(frames / seconds).toFixed(1)} frames/s, ` +
        `${Math.round(draws / Math.max(frames, 1))} draws/frame, ` +
        `longest freeze ${Math.round(Math.max(0, ...longTasks))} ms`
    )
    if (name !== 'Loading' && frames / seconds < minFps) tooSlow.push(name)
    report(profile)
  }

  const start = Date.now()
  await measure('Loading', async () => {
    await page.goto(`${uiUrl}/workspace/${workspaceId}?layout=${layout}`)
    await page.waitForFunction(() => window.__perf.draws > 200, null, { timeout: 120_000 })
    console.log(`City visible after ${((Date.now() - start) / 1000).toFixed(1)} s`)
  })
  await page.waitForTimeout(3000)

  await measure('Standing still', () => page.waitForTimeout(4000))
  const drag = async () => {
    await page.mouse.move(700, 450)
    await page.mouse.down()
    const end = Date.now() + 2000
    for (let i = 0; Date.now() < end; i++) await page.mouse.move(700 + (i % 60) * 4, 450 + (i % 60))
    await page.mouse.up()
  }
  await measure('Moving the camera', drag)

  // Look at the building in the middle of the city's radius from close by
  await page.evaluate(() => {
    const store = window.__canvasStore()
    const buildings = [...store.layoutPositions.values()].sort(
      (a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)
    )
    const { x, z } = buildings[Math.floor(buildings.length / 2)]
    store.setCamera({ position: { x, y: 28, z: z + 28 }, target: { x, y: 0, z } })
  })
  await page.waitForTimeout(3000)
  await measure('Close up', () => page.waitForTimeout(3000))
  await measure('Moving close up', drag)
} finally {
  await browser.close()
}

if (tooSlow.length > 0) {
  console.error(`\nBelow ${minFps} frames/s: ${tooSlow.join(', ')}`)
  process.exit(1)
}
if (minFps > 0) console.log(`\nAll measurements reached ${minFps} frames/s`)
