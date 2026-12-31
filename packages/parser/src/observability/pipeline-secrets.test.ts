import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { runParserPipeline } from './pipeline'
import { resetParserConfig } from '../config'
import { logger } from '../logger'

// Joined, so that no tool takes this file for a leak
const GITHUB_TOKEN = ['ghp', 'aB3dE5gH7jK9mN1pQ3sT5vW7yZ9bC1dE3fG5'].join('_')
const OTHER_TOKEN = ['ghp', 'zY8xW6vU4tS2rQ0pO8nM6lK4jI2hG0fE8dC6'].join('_')

describe('runParserPipeline secret scanning', () => {
  let dir: string
  let logged: string[]
  const saved = { ...process.env }

  const write = async (name: string, content: string): Promise<void> => {
    const file = path.join(dir, name)
    await fs.mkdir(path.dirname(file), { recursive: true })
    await fs.writeFile(file, content)
  }
  const run = (settings: Record<string, string>) => {
    Object.assign(process.env, settings)
    resetParserConfig()
    return runParserPipeline({ path: dir }, { name: 'r' })
  }
  const secretLines = () => logged.filter((line) => line.startsWith('warn ["Secrets '))

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pipeline-secrets-'))
    delete process.env.ENABLE_SECRET_SCANNING
    delete process.env.SECRET_ACTION
    logged = []
    for (const level of ['debug', 'info', 'warn', 'error'] as const) {
      vi.spyOn(logger, level).mockImplementation(((...args: unknown[]) => {
        logged.push(`${level} ${JSON.stringify(args)}`)
        return logger
      }) as never)
    }
    // The return type is stored in the graph, so this secret reaches it unless it is redacted
    await write(
      'src/client.ts',
      `export class Client {
  // line 2
  token(): '${GITHUB_TOKEN}' { return '${GITHUB_TOKEN}' }
  connect() { return login({ password: 'correct-horse-1' }) }
}
export function login(options: object) { return options }
`
    )
    await write('src/clean.ts', 'export function clean() { return 1 }\n')
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    process.env = { ...saved }
    resetParserConfig()
    await fs.rm(dir, { recursive: true, force: true })
  })

  it('warns by default: names the file and lines, never the value, and leaves the graph alone', async () => {
    const off = await run({ ENABLE_SECRET_SCANNING: 'false' })
    expect(secretLines()).toEqual([])

    const warned = await run({ ENABLE_SECRET_SCANNING: 'true' })
    expect(warned.nodes).toEqual(off.nodes)
    expect(warned.edges).toEqual(off.edges)

    expect(secretLines()).toHaveLength(2) // the file, then the import
    expect(secretLines()[0]).toContain('src/client.ts')
    expect(secretLines()[0]).toContain('GitHub Personal Access Token')
    expect(secretLines()[0]).toContain('[3,4]')
    expect(logged.join('\n')).not.toContain(GITHUB_TOKEN)
    expect(logged.join('\n')).not.toContain('correct-horse-1')
  })

  it('redact keeps secrets out of the graph and the code structure in it', async () => {
    const plain = await run({ ENABLE_SECRET_SCANNING: 'false' })
    expect(JSON.stringify(plain)).toContain(GITHUB_TOKEN)

    const redacted = await run({ ENABLE_SECRET_SCANNING: 'true', SECRET_ACTION: 'redact' })
    expect(JSON.stringify(redacted)).not.toContain(GITHUB_TOKEN)
    expect(redacted.nodes.map((n) => n.id)).toEqual(plain.nodes.map((n) => n.id))
    expect(redacted.edges.map((e) => [e.source, e.target, e.type])).toEqual(
      plain.edges.map((e) => [e.source, e.target, e.type])
    )
    expect(logged.join('\n')).not.toContain(GITHUB_TOKEN)
  })

  it('fail stops the run and says which file and line, without the value', async () => {
    const error = await run({ SECRET_ACTION: 'fail' }).then(
      () => undefined,
      (reason: unknown) => reason as Error
    )
    expect(error?.message).toContain('src/client.ts')
    expect(error?.message).toContain('GitHub Personal Access Token at line 3')
    expect(error?.message).toContain('SECRET_ACTION')
    expect(`${error?.message}${error?.stack}${logged.join('\n')}`).not.toContain(GITHUB_TOKEN)
    expect(error?.message).not.toContain(dir)
  })

  it('fail lets a repository without secrets through', async () => {
    await fs.rm(path.join(dir, 'src/client.ts'))
    const graph = await run({ SECRET_ACTION: 'fail' })
    expect(graph.nodes.some((n) => n.metadata.label === 'clean')).toBe(true)
  })

  it('covers package.json, whose dependency versions are stored', async () => {
    const version = `git+https://${OTHER_TOKEN}@github.com/acme/kit.git`
    await write('package.json', JSON.stringify({ name: 'demo', dependencies: { kit: version } }))
    await write('src/client.ts', "import { kit } from 'kit'\nexport const run = () => kit()\n")

    expect(JSON.stringify(await run({ SECRET_ACTION: 'warn' }))).toContain(OTHER_TOKEN)
    const redacted = JSON.stringify(await run({ SECRET_ACTION: 'redact' }))
    expect(redacted).not.toContain(OTHER_TOKEN)
    expect(redacted).toContain('@github.com/acme/kit.git')
    await expect(run({ SECRET_ACTION: 'fail' })).rejects.toThrow(/package\.json/)
  })

  it('keeps the log short when very many files hold secrets', async () => {
    for (let i = 0; i < 60; i++) {
      await write(`many/f${i}.ts`, `export const t${i} = '${OTHER_TOKEN}'\n`)
    }
    await run({ SECRET_ACTION: 'warn' })
    expect(secretLines().length).toBeLessThanOrEqual(21)
    expect(secretLines().at(-1)).toContain('"filesWithSecrets":61')
  })
})
