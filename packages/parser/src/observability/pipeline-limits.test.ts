import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { runParserPipeline } from './pipeline'
import { resetParserConfig } from '../config'

describe('runParserPipeline import limits', () => {
  let dir: string
  const saved = { ...process.env }

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pipeline-limits-'))
    resetParserConfig()
  })

  afterEach(async () => {
    process.env = { ...saved }
    resetParserConfig()
    await fs.rm(dir, { recursive: true, force: true })
  })

  it('fails before reading files when there are more than MAX_FILE_COUNT', async () => {
    process.env.MAX_FILE_COUNT = '2'
    for (const name of ['a.ts', 'b.ts', 'c.ts']) {
      await fs.writeFile(path.join(dir, name), 'export const x = 1\n')
    }
    await expect(runParserPipeline({ path: dir }, { name: 'r' })).rejects.toThrow(
      /Too many files: 3 exceeds limit of 2/
    )
  })

  it('keeps a file over MAX_FILE_SIZE_MB without its contents, marked as unparsed', async () => {
    process.env.MAX_FILE_SIZE_MB = '0.001' // about 1 KB
    await fs.writeFile(path.join(dir, 'small.ts'), 'export function small() { return 1 }\n')
    await fs.writeFile(
      path.join(dir, 'big.ts'),
      'export function big() { return 1 }\n' + '// pad\n'.repeat(400)
    )

    const ivm = await runParserPipeline({ path: dir }, { name: 'r' })
    const files = ivm.nodes.filter((n) => n.type === 'file')
    const big = files.find((n) => n.metadata.label === 'big.ts')
    const small = files.find((n) => n.metadata.label === 'small.ts')
    expect(big?.metadata.properties?.['parseError']).toMatch(/larger than the 0.001 MB limit/)
    expect(small?.metadata.properties?.['parseError']).toBeUndefined()
    // the oversized file contributes no functions
    expect(ivm.nodes.some((n) => n.metadata.label === 'big')).toBe(false)
    expect(ivm.nodes.some((n) => n.metadata.label === 'small')).toBe(true)
  })
})
