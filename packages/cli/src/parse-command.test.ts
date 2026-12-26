import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { CliError } from './errors.js'
import { runParse, toCliError } from './parse-command.js'

let dir: string
let project: string
let out: string

beforeEach(async () => {
  dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'cli-parse-')))
  project = path.join(dir, 'project')
  out = path.join(dir, 'out')
  await fs.mkdir(path.join(project, 'src'), { recursive: true })
  await fs.mkdir(out)
  await fs.writeFile(
    path.join(project, 'src', 'a.ts'),
    "import { b } from './b'\nexport class A { run() { return b() } }\n"
  )
  await fs.writeFile(path.join(project, 'src', 'b.ts'), 'export function b() { return 1 }\n')
})

afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true })
})

async function leftovers(): Promise<string[]> {
  return fs.readdir(out)
}

describe('runParse', () => {
  it('writes the graph as JSON and reports what it found', async () => {
    const file = path.join(out, 'graph.json')

    const summary = await runParse(project, { output: file })

    const graph = JSON.parse(await fs.readFile(file, 'utf-8')) as {
      nodes: { type: string; metadata: { label: string } }[]
      edges: unknown[]
    }
    expect(
      graph.nodes
        .filter((n) => n.type === 'file')
        .map((n) => n.metadata.label)
        .sort()
    ).toEqual(['a.ts', 'b.ts'])
    expect(graph.edges.length).toBeGreaterThan(0)
    expect(summary).toMatchObject({ format: 'json', files: 2, output: file })
  })

  it.each([
    ['d.puml', '@startuml'],
    ['d.mmd', 'flowchart'],
    ['d.drawio', '<mxfile'],
    ['d.svg', '<svg'],
    ['d.gltf', '"asset"'],
  ])('writes %s when the extension asks for it', async (name, marker) => {
    const file = path.join(out, name)
    await runParse(project, { output: file })
    expect(await fs.readFile(file, 'utf-8')).toContain(marker)
  })

  it('lets --format win over the extension', async () => {
    const file = path.join(out, 'diagram.txt')
    await runParse(project, { output: file, format: 'svg' })
    expect(await fs.readFile(file, 'utf-8')).toContain('<svg')
  })

  it('reads any local folder, including one outside the working directory', async () => {
    const file = path.join(out, 'g.json')
    await expect(runParse(project, { output: file })).resolves.toBeDefined()
  })

  describe('failures leave nothing behind', () => {
    it('rejects an unknown format before parsing', async () => {
      const file = path.join(out, 'x.json')
      await expect(runParse(project, { output: file, format: 'pdf' })).rejects.toThrow(
        /Unknown format "pdf".*json, plantuml/
      )
      expect(await leftovers()).toEqual([])
    })

    it('rejects an output extension it does not know', async () => {
      await expect(runParse(project, { output: path.join(out, 'x.xyz') })).rejects.toThrow(
        /--format/
      )
      expect(await leftovers()).toEqual([])
    })

    it('rejects a missing source folder', async () => {
      const error = await runParse(path.join(dir, 'nope'), {
        output: path.join(out, 'x.json'),
      }).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(CliError)
      expect((error as Error).message).toMatch(/nope/)
      expect(await leftovers()).toEqual([])
    })

    it('rejects a source that is a file', async () => {
      await expect(
        runParse(path.join(project, 'src', 'a.ts'), { output: path.join(out, 'x.json') })
      ).rejects.toThrow(/not a folder/)
    })

    it('rejects an output folder that does not exist, and does not create it', async () => {
      const file = path.join(dir, 'missing', 'x.json')
      await expect(runParse(project, { output: file })).rejects.toThrow(/folder .* does not exist/)
      await expect(fs.stat(path.join(dir, 'missing'))).rejects.toThrow()
    })

    it('rejects an output path that is a folder', async () => {
      await fs.mkdir(path.join(out, 'taken.json'))
      await expect(runParse(project, { output: path.join(out, 'taken.json') })).rejects.toThrow(
        /is a folder/
      )
    })

    it('rejects an unwritable output folder', async () => {
      if (process.getuid?.() === 0) return // root can write anywhere
      await fs.chmod(out, 0o555)
      try {
        await expect(runParse(project, { output: path.join(out, 'x.json') })).rejects.toThrow(
          /Cannot write/
        )
      } finally {
        await fs.chmod(out, 0o755)
      }
    })

    it('rejects a folder without source files', async () => {
      const empty = path.join(dir, 'empty')
      await fs.mkdir(empty)
      await expect(runParse(empty, { output: path.join(out, 'x.json') })).rejects.toThrow(
        /No TypeScript or JavaScript files/
      )
      expect(await leftovers()).toEqual([])
    })

    it('leaves an existing output file untouched when the run fails', async () => {
      const file = path.join(out, 'keep.png')
      await fs.writeFile(file, 'old contents')
      // PNG needs puppeteer, which is not installed here
      const failed = await runParse(
        project,
        { output: file },
        { loadPuppeteer: () => Promise.resolve(null) }
      ).catch((e: unknown) => e)
      expect(failed).toBeInstanceOf(CliError)
      expect(await fs.readFile(file, 'utf-8')).toBe('old contents')
      expect(await leftovers()).toEqual(['keep.png'])
    })
  })

  describe('Git URLs', () => {
    it('rejects a URL that is not HTTPS', async () => {
      await expect(
        runParse('http://github.com/o/r.git', { output: path.join(out, 'x.json') })
      ).rejects.toThrow(/https/i)
    })

    it('rejects a host that is not allowed', async () => {
      await expect(
        runParse('https://example.com/o/r.git', { output: path.join(out, 'x.json') })
      ).rejects.toThrow(/not allowed|allowed/i)
    })

    it('rejects a URL that carries credentials', async () => {
      await expect(
        runParse('https://user:pw@github.com/o/r.git', { output: path.join(out, 'x.json') })
      ).rejects.toThrow()
    })

    it('rejects a bad branch name', async () => {
      await expect(
        runParse('https://github.com/o/r.git', { output: path.join(out, 'x.json'), branch: '--x' })
      ).rejects.toThrow(/branch/i)
    })

    it('removes the access token from any message', () => {
      const error = toCliError(new Error('fatal: https://SECRETTOKEN123@github.com/o/r failed'), [
        'SECRETTOKEN123',
      ])
      expect(error).toBeInstanceOf(CliError)
      expect(error.message).not.toContain('SECRETTOKEN123')
      expect(error.message).toContain('***')
    })

    it('never shows the access token when a clone fails', async () => {
      // A repository that does not exist: GitHub refuses the clone (a made-up token is sent)
      const error = await runParse(
        'https://github.com/no-such-owner-zz9/no-such-repo-zz9.git',
        { output: path.join(out, 'x.json') },
        { env: { DIAGRAM_BUILDER_GIT_TOKEN: 'SECRETTOKEN123' } }
      ).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(CliError)
      expect((error as Error).message).toMatch(/Failed to clone/)
      expect((error as Error).message).not.toContain('SECRETTOKEN123')
      expect(await leftovers()).toEqual([])
    }, 60000)
  })
})
