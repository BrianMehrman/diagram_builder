import { describe, it, expect, afterEach } from 'vitest'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { cloneRepository, listRemoteBranches, cloneAtCommit } from './git-cloner'

// Nothing listens on port 1, so these clones fail at once without any network access.
const UNREACHABLE = 'https://127.0.0.1:1/owner/repo.git'
const TOKEN = 'tok-3f9a1c7e2b5d4a68'

describe('git-cloner credentials', () => {
  let tmp: string | undefined
  afterEach(async () => {
    if (tmp) await fs.rm(tmp, { recursive: true, force: true })
    tmp = undefined
  })

  it('does not put the token in the error of a failed clone', async () => {
    const error = await cloneRepository(UNREACHABLE, { auth: { token: TOKEN } }).then(
      () => undefined,
      (e: unknown) => e
    )
    expect(error).toBeInstanceOf(Error)
    const message = (error as Error).message
    expect(message).toContain('Failed to clone repository')
    expect(message).not.toContain('not permitted')
    expect(message).not.toContain(TOKEN)
  }, 30000)

  it('does not put the token in the error when the token is written into the URL by the caller', async () => {
    const error = await cloneRepository(`https://${TOKEN}@127.0.0.1:1/owner/repo.git`).then(
      () => undefined,
      (e: unknown) => e
    )
    expect((error as Error).message).not.toContain(TOKEN)
    expect((error as Error).message).not.toContain('not permitted')
  }, 30000)

  it('does not put credentials in remote listing or commit clone errors', async () => {
    const url = `https://user:${TOKEN}@127.0.0.1:1/owner/repo.git`
    const listed = await listRemoteBranches(url).then(
      () => undefined,
      (e: unknown) => e
    )
    expect((listed as Error).message).not.toContain(TOKEN)
    const atCommit = await cloneAtCommit(url, 'abc123').then(
      () => undefined,
      (e: unknown) => e
    )
    expect((atCommit as Error).message).not.toContain(TOKEN)
  }, 30000)

  it('rejects branch names that git would read as options, before running git', async () => {
    await expect(
      cloneRepository(UNREACHABLE, { branch: '--upload-pack=touch /tmp/pwned' })
    ).rejects.toThrow(/Invalid branch/)
  })

  it('does not follow redirects and disables the ext and file transports', async () => {
    // The configuration is applied to every clone; check it through the exported helper
    const { hardenedGitConfig } = await import('./git-cloner')
    const config = hardenedGitConfig()
    expect(config).toContain('http.followRedirects=false')
    expect(config).toContain('protocol.ext.allow=never')
    expect(config).toContain('protocol.file.allow=never')
  })

  it('keeps an error from leaving a partial clone behind in a caller-chosen directory', async () => {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cloner-test-'))
    const target = path.join(tmp, 'clone')
    await cloneRepository(UNREACHABLE, { targetDir: target }).catch(() => undefined)
    await expect(fs.stat(target)).rejects.toThrow()
  }, 30000)
})
