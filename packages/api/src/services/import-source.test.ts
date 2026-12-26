import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  buildImportSourcePolicy,
  isInsideRoot,
  parseLocalImportRoots,
  validateImportSource,
  type ImportSourcePolicy,
} from './import-source'
import { ValidationError } from '../errors'

const git = (source: string, extra: object = {}) => ({ source, type: 'git' as const, ...extra })
const local = (source: string) => ({ source, type: 'local' as const })

const policy = (over: Partial<ImportSourcePolicy> = {}): ImportSourcePolicy => ({
  allowedGitHosts: ['github.com', 'gitlab.com', 'bitbucket.org'],
  localRoots: [],
  allowAnyLocalFolder: false,
  ...over,
})

describe('buildImportSourcePolicy', () => {
  it('defaults to the three public hosts', () => {
    expect(buildImportSourcePolicy({ NODE_ENV: 'production' }).allowedGitHosts).toEqual([
      'github.com',
      'gitlab.com',
      'bitbucket.org',
    ])
  })

  it('takes self-hosted servers from configuration', () => {
    const p = buildImportSourcePolicy({
      NODE_ENV: 'production',
      ALLOWED_GIT_HOSTS: 'git.corp.example',
    })
    expect(p.allowedGitHosts).toEqual(['git.corp.example'])
  })

  it('production with no roots allows no local imports; development and test allow any', () => {
    expect(buildImportSourcePolicy({ NODE_ENV: 'production' }).allowAnyLocalFolder).toBe(false)
    expect(buildImportSourcePolicy({ NODE_ENV: 'development' }).allowAnyLocalFolder).toBe(true)
    expect(buildImportSourcePolicy({ NODE_ENV: 'test' }).allowAnyLocalFolder).toBe(true)
  })

  it('configured roots apply in every environment', () => {
    const p = buildImportSourcePolicy({
      NODE_ENV: 'development',
      LOCAL_IMPORT_ROOTS: '/srv/code, /opt/x',
    })
    expect(p.localRoots).toEqual(['/srv/code', '/opt/x'])
    expect(p.allowAnyLocalFolder).toBe(false)
  })
})

describe('parseLocalImportRoots', () => {
  it('ignores blanks and resolves relative entries', () => {
    expect(parseLocalImportRoots(' , ')).toEqual([])
    expect(parseLocalImportRoots(undefined)).toEqual([])
    expect(parseLocalImportRoots('rel/dir')).toEqual([path.resolve('rel/dir')])
  })
})

describe('isInsideRoot', () => {
  it('compares on path boundaries', () => {
    expect(isInsideRoot('/a/b', '/a/b')).toBe(true)
    expect(isInsideRoot('/a/b/c/d', '/a/b')).toBe(true)
    expect(isInsideRoot('/a/bc', '/a/b')).toBe(false)
    expect(isInsideRoot('/a', '/a/b')).toBe(false)
    expect(isInsideRoot('/a/b/../c', '/a/b')).toBe(false)
    expect(isInsideRoot('/other', '/a/b')).toBe(false)
  })
})

describe('validateImportSource: git', () => {
  it('accepts an https URL on an allowed host and returns the sanitized URL', async () => {
    const out = await validateImportSource(
      git('https://github.com/a/b.git', { branch: 'main' }),
      policy()
    )
    expect(out).toEqual({
      source: 'https://github.com/a/b.git',
      location: 'https://github.com/a/b.git',
    })
  })

  it.each([
    'git@github.com:a/b.git',
    'ssh://git@github.com/a/b.git',
    'http://github.com/a/b.git',
    'https://user:pw@github.com/a/b.git',
    'https://evilgithub.com/a/b.git',
    'https://github.com.evil.io/a/b.git',
    'https://127.0.0.1/a/b.git',
    'https://169.254.169.254/latest',
    'file:///etc',
  ])('rejects %s with a 400', async (url) => {
    const err = await validateImportSource(git(url), policy()).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ValidationError)
    expect((err as ValidationError).status).toBe(400)
  })

  it('allows a self-hosted server only when configured', async () => {
    const url = 'https://git.corp.example/team/app.git'
    await expect(validateImportSource(git(url), policy())).rejects.toBeInstanceOf(ValidationError)
    await expect(
      validateImportSource(git(url), policy({ allowedGitHosts: ['git.corp.example'] }))
    ).resolves.toMatchObject({ source: url })
  })

  it('rejects branch names that start with a dash', async () => {
    const err = await validateImportSource(
      git('https://github.com/a/b.git', { branch: '--upload-pack=x' }),
      policy()
    ).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ValidationError)
  })

  it('rejects SSH credentials', async () => {
    await expect(
      validateImportSource(
        git('https://github.com/a/b.git', {
          credentials: { type: 'ssh', sshKeyPath: '/home/u/.ssh/id' },
        }),
        policy()
      )
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('accepts an OAuth token', async () => {
    await expect(
      validateImportSource(
        git('https://github.com/a/b.git', { credentials: { type: 'oauth', token: 't' } }),
        policy()
      )
    ).resolves.toBeDefined()
  })
})

describe('validateImportSource: local folders', () => {
  let tmp: string
  let allowed: string
  let sibling: string
  let outside: string

  beforeAll(async () => {
    tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'import-src-')))
    allowed = path.join(tmp, 'b')
    sibling = path.join(tmp, 'bc')
    outside = path.join(tmp, 'outside')
    for (const dir of [path.join(allowed, 'project'), sibling, outside]) {
      await fs.mkdir(dir, { recursive: true })
    }
    await fs.symlink(outside, path.join(allowed, 'link-out'))
    await fs.symlink(path.join(allowed, 'project'), path.join(tmp, 'link-in'))
  })

  afterAll(async () => {
    await fs.rm(tmp, { recursive: true, force: true })
  })

  const p = () => policy({ localRoots: [allowed] })

  it('allows the root and folders inside it', async () => {
    await expect(validateImportSource(local(allowed), p())).resolves.toMatchObject({
      location: allowed,
    })
    const inner = path.join(allowed, 'project')
    await expect(validateImportSource(local(inner), p())).resolves.toMatchObject({
      location: inner,
    })
  })

  it('does not allow a sibling that only shares the name prefix', async () => {
    await expect(validateImportSource(local(sibling), p())).rejects.toBeInstanceOf(ValidationError)
  })

  it('does not allow ".." to climb out', async () => {
    await expect(
      validateImportSource(local(path.join(allowed, '..', 'outside')), p())
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('resolves symbolic links before comparing: a link out is refused, a link in is allowed', async () => {
    await expect(
      validateImportSource(local(path.join(allowed, 'link-out')), p())
    ).rejects.toBeInstanceOf(ValidationError)
    const out = await validateImportSource(local(path.join(tmp, 'link-in')), p())
    expect(out.location).toBe(path.join(allowed, 'project'))
    expect(out.source).toBe(path.join(tmp, 'link-in'))
  })

  it('handles a root that is itself reached through a link', async () => {
    const viaLink = policy({ localRoots: [path.join(tmp, 'link-in')] })
    await expect(
      validateImportSource(local(path.join(allowed, 'project')), viaLink)
    ).resolves.toBeDefined()
  })

  it('refuses a folder that does not exist, with the same message as one outside the roots', async () => {
    const missing = await validateImportSource(local(path.join(allowed, 'nope')), p()).catch(
      (e: unknown) => e as ValidationError
    )
    const outsideErr = await validateImportSource(local(outside), p()).catch(
      (e: unknown) => e as ValidationError
    )
    expect(missing).toBeInstanceOf(ValidationError)
    expect((missing as ValidationError).detail).toBe((outsideErr as ValidationError).detail)
  })

  it('production with no roots refuses every local import', async () => {
    await expect(validateImportSource(local(allowed), policy())).rejects.toThrow(
      /Local imports are not allowed/
    )
  })

  it('development with no roots keeps allowing any folder, even one that does not exist yet', async () => {
    const open = policy({ allowAnyLocalFolder: true })
    await expect(validateImportSource(local('/path/to/repo'), open)).resolves.toEqual({
      source: '/path/to/repo',
      location: '/path/to/repo',
    })
  })
})
