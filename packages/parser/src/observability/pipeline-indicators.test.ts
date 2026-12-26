import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { execFileSync } from 'child_process'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { runParserPipeline } from './pipeline'
import { resetParserConfig } from '../config'

const SOURCE = `/** @deprecated */
export class Old { run() {} }
export class Fresh { run() {} }
`

let dir: string
const saved = { ...process.env }

function git(args: string[], cwd = dir, date?: string): void {
  execFileSync('git', args, {
    cwd,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 't',
      GIT_AUTHOR_EMAIL: 't@e.com',
      GIT_COMMITTER_NAME: 't',
      GIT_COMMITTER_EMAIL: 't@e.com',
      ...(date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}),
    },
  })
}

async function commit(file: string, content: string, rootDir = dir): Promise<void> {
  await fs.mkdir(path.dirname(path.join(rootDir, file)), { recursive: true })
  await fs.writeFile(path.join(rootDir, file), content)
  git(['add', '-A'], rootDir)
  git(
    ['commit', '-qm', 'c', '--no-gpg-sign'],
    rootDir,
    new Date(Date.now() - 86400_000).toISOString()
  )
}

function propsOf(ivm: Awaited<ReturnType<typeof runParserPipeline>>, label: string) {
  return ivm.nodes.find((n) => n.metadata.label === label)?.metadata.properties ?? {}
}

beforeEach(async () => {
  dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'pipeline-ind-')))
  resetParserConfig()
})
afterEach(async () => {
  process.env = { ...saved }
  resetParserConfig()
  await fs.rm(dir, { recursive: true, force: true })
})

describe('runParserPipeline indicator data', () => {
  it('reports source flags, history and coverage on the nodes', async () => {
    git(['init', '-q', '-b', 'main'])
    await commit('src/a.ts', SOURCE)
    await commit('src/a.ts', SOURCE + '// edit\n')
    await commit('src/b.ts', 'export const b = 1\n')
    await fs.mkdir(path.join(dir, 'coverage'))
    await fs.writeFile(
      path.join(dir, 'coverage/lcov.info'),
      'SF:src/a.ts\nLF:10\nLH:8\nend_of_record\n'
    )

    const ivm = await runParserPipeline({ path: dir }, { name: 'r' })

    const file = propsOf(ivm, 'a.ts')
    expect(file['changeCount']).toBe(2)
    expect(file['testCoverage']).toBe(80)
    expect(file['isExported']).toBe(true)
    // classes carry their file's values
    expect(propsOf(ivm, 'Old')).toMatchObject({
      isDeprecated: true,
      changeCount: 2,
      testCoverage: 80,
    })
    expect(propsOf(ivm, 'Fresh')).toMatchObject({ isDeprecated: false, isExported: true })
    // a file the history never shows changing, with no report entry
    expect(propsOf(ivm, 'b.ts')['changeCount']).toBe(1)
    expect(propsOf(ivm, 'b.ts')['testCoverage']).toBeUndefined()
  })

  it('has no churn and no coverage for a plain folder: unknown, not zero', async () => {
    await fs.mkdir(path.join(dir, 'src'))
    await fs.writeFile(path.join(dir, 'src/a.ts'), SOURCE)

    const ivm = await runParserPipeline({ path: dir }, { name: 'r' })

    expect(propsOf(ivm, 'a.ts')['changeCount']).toBeUndefined()
    expect(propsOf(ivm, 'Old')['testCoverage']).toBeUndefined()
    expect(propsOf(ivm, 'Old')['isDeprecated']).toBe(true)
  })

  it('counts a subfolder of a repository by its own files', async () => {
    git(['init', '-q', '-b', 'main'])
    await commit('pkg/a.ts', SOURCE)
    await commit('pkg/a.ts', SOURCE + '// 2\n')
    await commit('other/z.ts', 'export const z = 1\n')

    const ivm = await runParserPipeline({ path: path.join(dir, 'pkg') }, { name: 'r' })

    expect(propsOf(ivm, 'a.ts')['changeCount']).toBe(2)
    expect(ivm.nodes.some((n) => n.metadata.label === 'z.ts')).toBe(false)
  })

  it('still imports when history cannot be read', async () => {
    git(['init', '-q', '-b', 'main'])
    await commit('a.ts', SOURCE)
    await commit('a.ts', SOURCE + '// 2\n')
    // a corrupt repository: git fails, the import must not
    await fs.writeFile(path.join(dir, '.git', 'HEAD'), 'garbage')

    const ivm = await runParserPipeline({ path: dir }, { name: 'r' })

    expect(ivm.nodes.some((n) => n.metadata.label === 'Old')).toBe(true)
    expect(propsOf(ivm, 'a.ts')['changeCount']).toBeUndefined()
  })

  it('reads no history when HISTORY_WINDOW_DAYS is 0', async () => {
    process.env.HISTORY_WINDOW_DAYS = '0'
    git(['init', '-q', '-b', 'main'])
    await commit('a.ts', SOURCE)
    await commit('a.ts', SOURCE + '// 2\n')

    const ivm = await runParserPipeline({ path: dir }, { name: 'r' })

    expect(propsOf(ivm, 'a.ts')['changeCount']).toBeUndefined()
  })
})
