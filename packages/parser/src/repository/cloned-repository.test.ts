import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { expect, it, vi } from 'vitest'
import { cloneRepository } from './git-cloner'
import { loadRepository } from './repository-loader'

// The real clone, over HTTP, is tested in packages/api/src/services/parse-runner.test.ts
vi.mock('./git-cloner', () => ({ cloneRepository: vi.fn() }))

it('reads the files of a clone, and removes it when asked', async () => {
  const clone = await fs.mkdtemp(path.join(os.tmpdir(), 'clone-'))
  await fs.writeFile(path.join(clone, 'one.ts'), 'export {}')
  vi.mocked(cloneRepository).mockResolvedValue(clone)

  const context = await loadRepository({ url: 'https://example.com/r.git', branch: 'feature' })

  expect(vi.mocked(cloneRepository).mock.calls[0]?.[1]).toMatchObject({ branch: 'feature' })
  expect(context.metadata.type).toBe('git')
  expect(context.files.map((file) => path.basename(file))).toEqual(['one.ts'])
  await context.cleanup!()
  await expect(fs.access(clone)).rejects.toThrow()
})
