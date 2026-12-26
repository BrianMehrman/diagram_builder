/**
 * Runs the built command in a child process, the way a user does: arguments in, exit code,
 * stdout, stderr and files out. Needs the core and parser packages built (CI builds them first).
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const cliRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const binary = path.join(cliRoot, 'dist', 'index.js')

interface Run {
  code: number | null
  stdout: string
  stderr: string
}

function run(args: string[], env: Record<string, string> = {}): Run {
  const result = spawnSync(process.execPath, [binary, ...args], {
    encoding: 'utf-8',
    cwd: dir,
    env: { PATH: process.env['PATH'] ?? '', HOME: process.env['HOME'] ?? '', ...env },
    timeout: 90000,
  })
  return { code: result.status, stdout: result.stdout, stderr: result.stderr }
}

let dir: string
let project: string

beforeAll(() => {
  // Build what is being tested, so a stale dist cannot pass
  execFileSync('npx', ['tsc'], { cwd: cliRoot, stdio: 'pipe' })
}, 120000)

beforeEach(async () => {
  dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'cli-bin-')))
  project = path.join(dir, 'project')
  await fs.mkdir(path.join(project, 'src'), { recursive: true })
  await fs.writeFile(
    path.join(project, 'src', 'a.ts'),
    "import { b } from './b'\nexport class A { run() { return b() } }\n"
  )
  await fs.writeFile(path.join(project, 'src', 'b.ts'), 'export function b() { return 1 }\n')
})

afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true })
})

describe('diagram-builder parse (built binary)', () => {
  it('writes a JSON graph, prints one summary line and nothing on stderr', async () => {
    const result = run(['parse', project, '-o', 'graph.json'])

    expect(result.code).toBe(0)
    expect(result.stderr).toBe('')
    expect(result.stdout.trim().split('\n')).toHaveLength(1)
    expect(result.stdout).toMatch(
      /^Wrote graph\.json \(json, [\d.]+ KB\): 2 files, \d+ nodes, \d+ edges/
    )
    const graph = JSON.parse(await fs.readFile(path.join(dir, 'graph.json'), 'utf-8')) as {
      nodes: unknown[]
    }
    expect(graph.nodes.length).toBeGreaterThan(2)
  }, 120000)

  it.each([
    ['d.puml', '@startuml'],
    ['d.mmd', 'flowchart'],
    ['d.drawio', '<mxfile'],
    ['d.svg', '<svg'],
    ['d.gltf', '"asset"'],
  ])(
    'writes %s',
    async (name, marker) => {
      const result = run(['parse', project, '-o', name])
      expect(result.code).toBe(0)
      expect(await fs.readFile(path.join(dir, name), 'utf-8')).toContain(marker)
    },
    120000
  )

  it('lets --format win over the extension', async () => {
    const result = run(['parse', project, '-o', 'out.txt', '--format', 'mermaid'])
    expect(result.code).toBe(0)
    expect(await fs.readFile(path.join(dir, 'out.txt'), 'utf-8')).toContain('flowchart')
  }, 120000)

  it('prints the formats in --help', () => {
    const result = run(['parse', '--help'])
    expect(result.code).toBe(0)
    expect(result.stdout.replace(/\s+/g, ' ')).toContain(
      'json, plantuml, mermaid, drawio, gltf, svg, png'
    )
  }, 120000)

  describe('failures exit 1 with a short message, no stack trace and no file', () => {
    async function expectClean(result: Run, message: RegExp): Promise<void> {
      expect(result.code).toBe(1)
      expect(result.stderr).toMatch(message)
      expect(result.stderr).not.toMatch(/\n\s+at /)
      expect(result.stderr.trim().split('\n').length).toBeLessThanOrEqual(2)
      expect(result.stdout).toBe('')
      expect(await fs.readdir(dir)).toEqual(['project'])
    }

    it('unknown format', async () => {
      await expectClean(
        run(['parse', project, '-o', 'x.json', '--format', 'pdf']),
        /Unknown format "pdf".*json, plantuml/
      )
    }, 120000)

    it('unknown extension', async () => {
      await expectClean(run(['parse', project, '-o', 'x.xyz']), /--format/)
    }, 120000)

    it('missing folder', async () => {
      await expectClean(run(['parse', 'no-such-folder', '-o', 'x.json']), /Folder not found/)
    }, 120000)

    it('missing output folder', async () => {
      const result = run(['parse', project, '-o', 'nope/x.json'])
      expect(result.code).toBe(1)
      expect(result.stderr).toMatch(/does not exist/)
      await expect(fs.stat(path.join(dir, 'nope'))).rejects.toThrow()
    }, 120000)

    it('no -o', async () => {
      const result = run(['parse', project])
      expect(result.code).toBe(1)
      expect(result.stderr).toMatch(/--output/)
    }, 120000)

    it('PNG without puppeteer', async () => {
      await expectClean(run(['parse', project, '-o', 'x.png']), /puppeteer/)
    }, 120000)

    it('a Git URL on a host that is not allowed', async () => {
      await expectClean(
        run(['parse', 'https://example.com/o/r.git', '-o', 'x.json']),
        /not allowed/
      )
    }, 120000)

    it('a clone that fails, without showing the access token', async () => {
      const result = run(
        ['parse', 'https://github.com/no-such-owner-zz9/no-such-repo-zz9.git', '-o', 'x.json'],
        { DIAGRAM_BUILDER_GIT_TOKEN: 'SECRETTOKEN123' }
      )
      await expectClean(result, /Failed to clone/)
      expect(result.stdout + result.stderr).not.toContain('SECRETTOKEN123')
    }, 120000)
  })
})
