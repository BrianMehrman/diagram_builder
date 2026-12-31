import { describe, it, expect, afterEach } from 'vitest'
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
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

/** Serves the Git repositories of a folder over HTTP, as a Git host does */
async function serveGit(folder: string): Promise<{ url: string; close: () => Promise<void> }> {
  const server = createServer((req, res) => {
    const { pathname, search } = new URL(req.url ?? '/', 'http://git')
    const git = spawn('git', ['http-backend'], {
      env: {
        PATH: process.env.PATH,
        GIT_PROJECT_ROOT: folder,
        GIT_HTTP_EXPORT_ALL: '1',
        REQUEST_METHOD: req.method,
        PATH_INFO: pathname,
        QUERY_STRING: search.slice(1),
        CONTENT_TYPE: req.headers['content-type'] ?? '',
        HTTP_CONTENT_ENCODING: req.headers['content-encoding'] ?? '',
        GIT_PROTOCOL: String(req.headers['git-protocol'] ?? ''),
      },
    })
    req.pipe(git.stdin)
    const parts: Buffer[] = []
    git.stdout.on('data', (part: Buffer) => parts.push(part))
    git.on('close', () => {
      const answer = Buffer.concat(parts)
      const end = answer.indexOf('\r\n\r\n')
      for (const line of answer.subarray(0, end).toString().split('\r\n')) {
        const [name = '', value = ''] = line.split(': ')
        if (name === 'Status') res.statusCode = parseInt(value, 10)
        else res.setHeader(name, value)
      }
      res.end(answer.subarray(end + 4))
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  }
}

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

  it('rejects when SECRET_ACTION is fail and a file holds a secret, without its value', async () => {
    const token = ['ghp', 'aB3dE5gH7jK9mN1pQ3sT5vW7yZ9bC1dE3fG5'].join('_')
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'leaky-'))
    const saved = process.env.SECRET_ACTION
    process.env.SECRET_ACTION = 'fail'
    try {
      await fs.writeFile(path.join(dir, 'a.ts'), `export const t = '${token}'\n`)
      const error = await runParseInChild({ path: dir }, 'leaky', { timeoutMs: 60000 }).then(
        () => undefined,
        (reason: unknown) => reason as Error
      )
      expect(error?.message).toMatch(/Secrets detected in a\.ts \(GitHub .* at line 1\)/)
      expect(error?.message).not.toContain(token)
    } finally {
      if (saved === undefined) delete process.env.SECRET_ACTION
      else process.env.SECRET_ACTION = saved
      await fs.rm(dir, { recursive: true, force: true })
    }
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

  it('clones a Git repository on its default branch, and removes the clone afterwards', async () => {
    const before = await leftoverClones()
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'git-host-'))
    const git = (...args: string[]) => execFileSync('git', ['-C', folder, ...args])
    const repository = path.join(folder, 'project')
    await fs.cp(FIXTURE, repository, { recursive: true })
    git('init', '-q', '-b', 'trunk', 'project')
    git('-C', 'project', 'add', '.')
    const author = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com']
    git('-C', 'project', ...author, '-c', 'commit.gpgsign=false', 'commit', '-qm', 'First')
    const host = await serveGit(folder)
    try {
      const url = `${host.url}/project/.git`
      const cloned = await runParseInChild({ url }, 'project', { timeoutMs: 60000 })
      const local = await runParseInChild({ path: FIXTURE }, 'project', { timeoutMs: 60000 })
      expect(cloned.nodes.length).toBeGreaterThan(0)
      expect(cloned.nodes.map((n) => n.metadata.label)).toEqual(
        local.nodes.map((n) => n.metadata.label)
      )
      expect(await leftoverClones()).toEqual(before)
    } finally {
      await host.close()
      await fs.rm(folder, { recursive: true, force: true })
    }
  }, 90000)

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
