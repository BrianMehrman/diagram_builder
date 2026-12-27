import { mkdir, mkdtemp, rm, symlink, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readPackageInfo } from './package-info'

describe('readPackageInfo', () => {
  let base: string
  let root: string
  const write = async (file: string, content: unknown) => {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true })
    await writeFile(
      path.join(root, file),
      typeof content === 'string' ? content : JSON.stringify(content)
    )
  }
  const read = (...files: string[]) =>
    readPackageInfo(
      root,
      files.map((file) => path.join(root, file))
    )

  beforeEach(async () => {
    base = await mkdtemp(path.join(tmpdir(), 'package-info-'))
    root = path.join(base, 'repo')
    await mkdir(root)
  })
  afterEach(() => rm(base, { recursive: true, force: true }))

  it('joins the files of a repository with several packages; the outermost version counts', async () => {
    await write('package.json', { name: 'all', dependencies: { zod: '4' } })
    await write('packages/a/package.json', {
      name: '@own/a',
      dependencies: { zod: '3', react: '19' },
      devDependencies: { vitest: '4' },
    })
    expect(await read('packages/a/src/deep/x.ts')).toEqual({
      ownNames: new Set(['all', '@own/a']),
      dependencies: { zod: '4', react: '19' },
      devDependencies: { vitest: '4' },
    })
  })

  it('never reads outside the repository', async () => {
    await writeFile(path.join(base, 'package.json'), '{"name":"outside"}')
    await write('src/a.ts', '')
    await symlink(path.join(base, 'package.json'), path.join(root, 'src/package.json'))
    expect((await read('src/a.ts')).ownNames).toEqual(new Set())
  })

  it('skips damaged files and fields', async () => {
    await write('package.json', '{ damaged')
    await write('a/package.json', { name: 7, dependencies: ['x'], devDependencies: { y: '1' } })
    expect(await read('a/x.ts')).toEqual({
      ownNames: new Set(),
      dependencies: {},
      devDependencies: { y: '1' },
    })
  })
})
