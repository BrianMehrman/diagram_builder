import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'

vi.mock('./git-cloner', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./git-cloner')>()),
  cloneRepository: vi.fn(),
}))

import { cloneRepository } from './git-cloner'
import { loadRepository } from './repository-loader'
import { resetParserConfig } from '../config'
import { assertRepositorySize, directorySizeBytes, RepositoryTooLargeError } from './repo-size'

let folder: string

beforeEach(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'repo-size-'))
  await fs.mkdir(path.join(folder, '.git'))
  await fs.writeFile(path.join(folder, '.git', 'pack'), Buffer.alloc(1024 * 1024))
  await fs.writeFile(path.join(folder, 'a.ts'), 'export const a = 1\n')
})

afterEach(async () => {
  delete process.env.MAX_REPO_SIZE_MB
  resetParserConfig()
  await fs.rm(folder, { recursive: true, force: true })
})

describe('repository size', () => {
  it('adds up every file, .git included', async () => {
    const size = await directorySizeBytes(folder, Number.MAX_SAFE_INTEGER)
    expect(size).toBe(1024 * 1024 + 'export const a = 1\n'.length)
  })

  it('accepts a clone within the limit and refuses one over it', async () => {
    await expect(assertRepositorySize(folder, 2)).resolves.toBeUndefined()
    await expect(assertRepositorySize(folder, 1)).rejects.toBeInstanceOf(RepositoryTooLargeError)
  })

  it('refuses an oversized clone when loading, and removes it', async () => {
    process.env.MAX_REPO_SIZE_MB = '1'
    resetParserConfig()
    vi.mocked(cloneRepository).mockResolvedValue(folder)

    await expect(loadRepository({ url: 'https://github.com/a/b.git' })).rejects.toThrow(
      /larger than the limit of 1 MB/
    )
    await expect(fs.stat(folder)).rejects.toThrow()
  })

  it('loads a clone within the limit', async () => {
    process.env.MAX_REPO_SIZE_MB = '5'
    resetParserConfig()
    vi.mocked(cloneRepository).mockResolvedValue(folder)

    const context = await loadRepository({ url: 'https://github.com/a/b.git' })

    expect(context.files.length).toBe(1)
  })
})
