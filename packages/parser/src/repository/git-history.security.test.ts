import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { execFileSync } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { readChurn, gitReadEnvironment } from './git-history'

/**
 * A folder the user supplies carries its own Git configuration. Reading its history must
 * never run a program that configuration names. Every test here builds a real repository
 * whose configuration points at a marker program; the marker file must stay absent.
 */

let work: string
let repo: string
let marker: string
let markerProgram: string

function git(args: string[], cwd = repo, env: Record<string, string> = {}): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf-8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 't',
      GIT_AUTHOR_EMAIL: 't@example.com',
      GIT_COMMITTER_NAME: 't',
      GIT_COMMITTER_EMAIL: 't@example.com',
      ...env,
    },
  })
}

function commit(files: Record<string, string>, daysAgo: number): void {
  for (const [name, content] of Object.entries(files))
    fs.writeFileSync(path.join(repo, name), content)
  git(['add', '-A'])
  const date = new Date(Date.now() - daysAgo * 86400_000).toISOString()
  git(['commit', '-q', '-m', 'c', '--no-gpg-sign'], repo, {
    GIT_AUTHOR_DATE: date,
    GIT_COMMITTER_DATE: date,
  })
}

beforeEach(() => {
  work = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'history-sec-')))
  repo = path.join(work, 'repo')
  fs.mkdirSync(repo)
  marker = path.join(work, 'marker')
  markerProgram = path.join(work, 'marker.sh')
  // Writes the marker, then fails like a program that is not a real signer or transport
  fs.writeFileSync(markerProgram, `#!/bin/sh\necho ran >> "${marker}"\nexit 1\n`, { mode: 0o755 })
  git(['init', '-q', '-b', 'main'])
})

afterEach(() => {
  fs.rmSync(work, { recursive: true, force: true })
})

describe('readChurn on a folder with hostile Git configuration', () => {
  it('does not run gpg.program for a signed commit (log.showSignature)', async () => {
    git(['config', 'log.showSignature', 'true'])
    git(['config', 'gpg.program', markerProgram])
    git(['config', 'gpg.ssh.program', markerProgram])
    commit({ 'a.ts': '1' }, 5)
    // A commit with a (fake) signature header that really changes a.ts
    const parent = git(['rev-parse', 'HEAD']).trim()
    fs.writeFileSync(path.join(repo, 'a.ts'), '2')
    git(['add', '-A'])
    const tree = git(['write-tree']).trim()
    const raw = [
      `tree ${tree}`,
      `parent ${parent}`,
      'author t <t@example.com> 1700000000 +0000',
      'committer t <t@example.com> 1700000000 +0000',
      'gpgsig -----BEGIN PGP SIGNATURE-----',
      ' ',
      ' fake',
      ' -----END PGP SIGNATURE-----',
      '',
      'signed',
      '',
    ].join('\n')
    fs.writeFileSync(path.join(work, 'commit.txt'), raw)
    const signed2 = git(
      ['hash-object', '-t', 'commit', '-w', '--literally', path.join(work, 'commit.txt')],
      repo
    ).trim()
    git(['update-ref', 'refs/heads/main', signed2])

    const churn = await readChurn(repo, { windowDays: 3650 })

    expect(fs.existsSync(marker)).toBe(false)
    expect(churn?.counts.get('a.ts')).toBe(2)
  })

  it('does not run core.fsmonitor', async () => {
    commit({ 'a.ts': '1' }, 5)
    commit({ 'a.ts': '2' }, 4)
    git(['config', 'core.fsmonitor', markerProgram])

    await readChurn(repo, { windowDays: 365 })

    expect(fs.existsSync(marker)).toBe(false)
  })

  it('does not fetch missing objects from a remote the folder names (partial clone)', async () => {
    commit({ 'a.ts': '1' }, 5)
    commit({ 'a.ts': '2' }, 4)
    commit({ 'a.ts': '3' }, 3)
    git(['config', 'uploadpack.allowFilter', 'true'])
    git(['config', 'uploadpack.allowAnySHA1InWant', 'true'])
    const partial = path.join(work, 'partial')
    git(
      ['clone', '-q', '--no-local', '--no-checkout', '--filter=tree:0', `file://${repo}`, partial],
      work
    )
    // The folder now says: missing trees come from here, fetched with these programs
    git(['config', 'remote.origin.url', 'ssh://example.invalid/repo.git'], partial)
    git(['config', 'core.sshCommand', markerProgram], partial)
    git(['config', 'remote.origin.uploadpack', markerProgram], partial)
    git(['config', 'remote.origin.proxy', markerProgram], partial)
    git(['config', 'core.gitProxy', markerProgram], partial)
    git(['config', 'protocol.ssh.allow', 'always'], partial)
    git(['config', 'protocol.ext.allow', 'always'], partial)

    await readChurn(partial, { windowDays: 365 })

    expect(fs.existsSync(marker)).toBe(false)
  })

  it('does not run a transport named by an ext:: remote', async () => {
    commit({ 'a.ts': '1' }, 5)
    commit({ 'a.ts': '2' }, 4)
    git(['config', 'remote.origin.url', `ext::${markerProgram}`])
    git(['config', 'remote.origin.promisor', 'true'])
    git(['config', 'extensions.partialClone', 'origin'])
    git(['config', 'protocol.ext.allow', 'always'])

    await readChurn(repo, { windowDays: 365 })

    expect(fs.existsSync(marker)).toBe(false)
  })

  it('still counts churn in an ordinary local folder', async () => {
    git(['config', 'user.name', 'someone'])
    commit({ 'a.ts': '1' }, 5)
    commit({ 'a.ts': '2' }, 4)

    const churn = await readChurn(repo, { windowDays: 365 })

    expect(churn?.counts.get('a.ts')).toBe(2)
  })
})

describe('gitReadEnvironment', () => {
  it('passes git only what it needs, never the API secrets', () => {
    const env = gitReadEnvironment({
      PATH: '/usr/bin',
      HOME: '/home/x',
      JWT_SECRET: 'secret-secret-secret-secret-secret',
      NEO4J_PASSWORD: 'pw',
      REDIS_PASSWORD: 'pw2',
      DIAGRAM_BUILDER_GIT_TOKEN: 'tok',
      GIT_SSH_COMMAND: markerProgram,
      GIT_DIR: '/elsewhere',
    })

    expect(env.PATH).toBe('/usr/bin')
    expect(Object.keys(env)).not.toContain('JWT_SECRET')
    expect(Object.keys(env)).not.toContain('NEO4J_PASSWORD')
    expect(Object.keys(env)).not.toContain('REDIS_PASSWORD')
    expect(Object.keys(env)).not.toContain('DIAGRAM_BUILDER_GIT_TOKEN')
    expect(Object.keys(env)).not.toContain('GIT_SSH_COMMAND')
    expect(Object.keys(env)).not.toContain('GIT_DIR')
    expect(env.GIT_ALLOW_PROTOCOL).toBe('')
    expect(env.GIT_NO_LAZY_FETCH).toBe('1')
    expect(env.GIT_CONFIG_NOSYSTEM).toBe('1')
    expect(env.GIT_TERMINAL_PROMPT).toBe('0')
  })
})
