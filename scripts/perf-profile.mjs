/**
 * Measure how fast a workspace loads and draws.
 *
 *   npm run perf -- <workspaceId> [city|basic3d]
 *
 * Needs the API and UI running (./scripts/init.sh). Opens the workspace in a separate
 * browser window using the real graphics card; it only reads data.
 */
/* global window, console, process, WebGL2RenderingContext, PerformanceObserver, requestAnimationFrame */
import { chromium } from '@playwright/test'

const [workspaceId, layout = 'city'] = process.argv.slice(2)
if (!workspaceId) {
  console.error('Usage: npm run perf -- <workspaceId> [city|basic3d]')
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
    report(profile)
  }

  const start = Date.now()
  await measure('Loading', async () => {
    await page.goto(`http://localhost:8742/workspace/${workspaceId}?layout=${layout}`)
    await page.waitForFunction(() => window.__perf.draws > 200, null, { timeout: 120_000 })
    console.log(`City visible after ${((Date.now() - start) / 1000).toFixed(1)} s`)
  })
  await page.waitForTimeout(3000)

  await measure('Standing still', () => page.waitForTimeout(4000))
  await measure('Moving the camera', async () => {
    await page.mouse.move(700, 450)
    await page.mouse.down()
    for (let i = 0; i < 20; i++) await page.mouse.move(700 + i * 12, 450 + i * 2)
    await page.mouse.up()
  })
} finally {
  await browser.close()
}
