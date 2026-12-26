import { describe, it, expect, afterEach } from 'vitest'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  ParseTimeoutError,
  activeParserPids,
  killActiveParsers,
  resolveWorker,
  runParseInChild,
} from './parse-runner'
import { ImportCancelledError } from './import-scheduler'
import { scratchRoot } from './import-scratch'

const FIXTURE = path.resolve(__dirname, '../../../../tests/fixtures/repositories/small-ts-repo')

const processExists = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

// Clones live in this process's own folder; it exists once an import has begun
const leftoverClones = async (): Promise<string[]> =>
  fs.readdir(scratchRoot()).then(
    (names) => names.filter((name) => name !== '.owner'),
    () => []
  )

describe('resolveWorker', () => {
  it('uses the compiled worker when it exists', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'worker-'))
    try {
      await fs.writeFile(path.join(dir, 'parse-worker.js'), '')
      const worker = resolveWorker(dir, ['--no-warnings'])
      expect(worker.script).toBe(path.join(dir, 'parse-worker.js'))
      expect(worker.execArgv).toEqual(['--no-warnings'])
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('falls back to the TypeScript worker and makes sure tsx is loaded', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'worker-'))
    try {
      const bare = resolveWorker(dir, [])
      expect(bare.script).toBe(path.join(dir, 'parse-worker.ts'))
      expect(bare.execArgv).toEqual(['--import', 'tsx'])

      const underTsx = resolveWorker(dir, [
        '--require',
        '/x/tsx/preflight.cjs',
        '--import',
        'file:///x/tsx/loader.mjs',
      ])
      expect(underTsx.execArgv).not.toContain('tsx')
      expect(underTsx.execArgv).toHaveLength(4)
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })
})

describe('runParseInChild', () => {
  afterEach(() => killActiveParsers())

  it('parses a folder in a child process and returns the graph', async () => {
    const ivm = await runParseInChild({ path: FIXTURE }, 'fixture', { timeoutMs: 60000 })
    expect(ivm.nodes.length).toBeGreaterThan(0)
    expect(ivm.metadata.name).toBe('fixture')
    expect(activeParserPids()).toEqual([])
  }, 90000)

  it('keeps the event loop free while the child parses', async () => {
    let longest = 0
    let last = Date.now()
    const ticker = setInterval(() => {
      const now = Date.now()
      longest = Math.max(longest, now - last)
      last = now
    }, 10)
    try {
      const repo = path.resolve(__dirname, '../../../parser/src')
      await runParseInChild({ path: repo }, 'parser-src', { timeoutMs: 120000 })
    } finally {
      clearInterval(ticker)
    }
    // Parsing in this process would block the loop for seconds; the ticker kept running
    expect(longest).toBeLessThan(500)
  }, 150000)

  it('stops the parse when the time limit passes, and the child process is gone', async () => {
    const started = Date.now()
    const run = runParseInChild({ path: path.resolve(__dirname, '../../../parser/src') }, 'big', {
      timeoutMs: 100,
    })
    // wait for the child to exist
    await new Promise((r) => setTimeout(r, 20))
    const pids = activeParserPids()
    expect(pids).toHaveLength(1)

    await expect(run).rejects.toBeInstanceOf(ParseTimeoutError)
    await expect(run).rejects.toThrow(/timed out/)
    expect(Date.now() - started).toBeLessThan(5000)

    await new Promise((r) => setTimeout(r, 200))
    expect(processExists(pids[0] as number)).toBe(false)
    expect(activeParserPids()).toEqual([])
  }, 30000)

  it('rejects when the parse fails', async () => {
    await expect(
      runParseInChild({ path: '/definitely/not/here' }, 'x', { timeoutMs: 60000 })
    ).rejects.toThrow(/Directory not found/)
  }, 90000)

  it('rejects when the child dies without answering', async () => {
    const run = runParseInChild({ path: path.resolve(__dirname, '../../../parser/src') }, 'big', {
      timeoutMs: 120000,
    })
    await new Promise((r) => setTimeout(r, 20))
    const [pid] = activeParserPids()
    process.kill(pid as number, 'SIGKILL')
    await expect(run).rejects.toThrow(/stopped unexpectedly \(signal SIGKILL\)/)
  }, 30000)

  it('removes the clone directory when a Git import fails, and keeps the token out of the error', async () => {
    const before = await leftoverClones()
    const token = 'tok-9f8e7d6c5b4a'
    const error = await runParseInChild(
      { url: 'https://127.0.0.1:1/o/r.git', auth: { token } },
      'x',
      { timeoutMs: 60000 }
    ).catch((e: unknown) => e as Error)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toContain('Failed to clone')
    expect((error as Error).message).not.toContain(token)
    expect(await leftoverClones()).toEqual(before)
  }, 90000)

  it('removes the clone directory when the parse times out', async () => {
    const before = await leftoverClones()
    await expect(
      runParseInChild({ url: 'https://127.0.0.1:1/o/r.git' }, 'x', { timeoutMs: 1 })
    ).rejects.toBeInstanceOf(ParseTimeoutError)
    expect(await leftoverClones()).toEqual(before)
  }, 30000)

  describe('processes the worker starts', () => {
    // A worker that starts a long-running grandchild (as `git clone` is) and then waits
    const writeStandIn = async (dir: string): Promise<{ script: string; pidFile: string }> => {
      const pidFile = path.join(dir, 'grandchild.pid')
      const script = path.join(dir, 'worker.js')
      await fs.writeFile(
        script,
        `const { spawn } = require('node:child_process')
const fs = require('node:fs')
const grandchild = spawn('sleep', ['300'], { stdio: 'ignore' })
fs.writeFileSync(${JSON.stringify(pidFile)}, String(grandchild.pid))
process.once('message', (m) => { if (m.name === 'finish') process.send({ type: 'error', message: 'done' }) })
setInterval(() => {}, 1000)
`
      )
      return { script, pidFile }
    }
    // A killed process is reaped by the system a moment later
    const expectGone = async (pid: number): Promise<void> => {
      for (let i = 0; i < 40 && processExists(pid); i++) await new Promise((r) => setTimeout(r, 50))
      expect(processExists(pid)).toBe(false)
    }
    const readPid = async (file: string): Promise<number> => {
      for (let i = 0; i < 50; i++) {
        try {
          return Number(await fs.readFile(file, 'utf8'))
        } catch {
          await new Promise((r) => setTimeout(r, 50))
        }
      }
      throw new Error('stand-in grandchild never started')
    }

    it('ends a grandchild when the parse times out', async () => {
      const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'standin-'))
      try {
        const { script, pidFile } = await writeStandIn(dir)
        const run = runParseInChild({ path: dir }, 'x', {
          timeoutMs: 800,
          worker: { script, execArgv: [] },
        })
        const grandchild = await readPid(pidFile)
        expect(processExists(grandchild)).toBe(true)
        await expect(run).rejects.toBeInstanceOf(ParseTimeoutError)
        await expectGone(grandchild)
      } finally {
        await fs.rm(dir, { recursive: true, force: true })
      }
    }, 20000)

    it('ends the worker and its grandchild when the import is cancelled, and removes the clone', async () => {
      const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'standin-'))
      try {
        const { script, pidFile } = await writeStandIn(dir)
        const controller = new AbortController()
        const run = runParseInChild({ url: 'https://127.0.0.1:1/o/r.git' }, 'x', {
          timeoutMs: 60000,
          worker: { script, execArgv: [] },
          signal: controller.signal,
        })
        const grandchild = await readPid(pidFile)
        expect(processExists(grandchild)).toBe(true)

        controller.abort(new ImportCancelledError('deleted'))

        await expect(run).rejects.toBeInstanceOf(ImportCancelledError)
        await expectGone(grandchild)
        expect(activeParserPids()).toEqual([])
        expect(await leftoverClones()).toEqual([])
      } finally {
        await fs.rm(dir, { recursive: true, force: true })
      }
    }, 20000)

    it('never starts the worker when the import was cancelled before it began', async () => {
      const controller = new AbortController()
      controller.abort(new ImportCancelledError('deleted'))

      await expect(
        runParseInChild({ path: '/nonexistent' }, 'x', {
          timeoutMs: 60000,
          signal: controller.signal,
        })
      ).rejects.toBeInstanceOf(ImportCancelledError)
      expect(activeParserPids()).toEqual([])
    })

    it('ends a grandchild when the worker crashes', async () => {
      const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'standin-'))
      try {
        const { script, pidFile } = await writeStandIn(dir)
        const run = runParseInChild({ path: dir }, 'x', {
          timeoutMs: 60000,
          worker: { script, execArgv: [] },
        })
        const grandchild = await readPid(pidFile)
        process.kill(activeParserPids()[0] as number, 'SIGKILL')
        await expect(run).rejects.toThrow(/stopped unexpectedly/)
        await expectGone(grandchild)
      } finally {
        await fs.rm(dir, { recursive: true, force: true })
      }
    }, 20000)

    it('ends a grandchild when the API shuts down', async () => {
      const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'standin-'))
      try {
        const { script, pidFile } = await writeStandIn(dir)
        const run = runParseInChild({ path: dir }, 'x', {
          timeoutMs: 60000,
          worker: { script, execArgv: [] },
        })
        const grandchild = await readPid(pidFile)
        killActiveParsers()
        await run.catch(() => undefined)
        await expectGone(grandchild)
      } finally {
        await fs.rm(dir, { recursive: true, force: true })
      }
    }, 20000)
  })
})
