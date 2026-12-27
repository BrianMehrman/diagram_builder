import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { execFileSync } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { readChurn } from './git-history'

let repo: string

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

function commit(files: Record<string, string>, daysAgo = 1): void {
  for (const [name, content] of Object.entries(files)) {
    const full = path.join(repo, name)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, content)
  }
  git(['add', '-A'])
  const date = new Date(Date.now() - daysAgo * 86400_000).toISOString()
  git(['commit', '-m', 'c', '--no-gpg-sign'], repo, {
    GIT_AUTHOR_DATE: date,
    GIT_COMMITTER_DATE: date,
  })
}

beforeEach(() => {
  repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'history-')))
  git(['init', '-q', '-b', 'main'])
})

afterEach(() => {
  fs.rmSync(repo, { recursive: true, force: true })
})

describe('readChurn', () => {
  it('counts the commits that touched each file', async () => {
    commit({ 'a.ts': '1', 'b.ts': '1' }, 5)
    commit({ 'a.ts': '2' }, 4)
    commit({ 'a.ts': '3' }, 3)

    const churn = await readChurn(repo, { windowDays: 365 })

    expect(churn?.counts.get('a.ts')).toBe(3)
    expect(churn?.counts.get('b.ts')).toBe(1)
    expect(churn?.counts.has('c.ts')).toBe(false)
  })

  it('returns nothing outside a git repository', async () => {
    const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'plain-'))
    try {
      expect(await readChurn(plain, { windowDays: 365 })).toBeNull()
    } finally {
      fs.rmSync(plain, { recursive: true, force: true })
    }
  })

  it('returns nothing when there is a single commit, which says nothing about change', async () => {
    commit({ 'a.ts': '1' })
    expect(await readChurn(repo, { windowDays: 365 })).toBeNull()
  })

  it('returns nothing for a repository without commits', async () => {
    expect(await readChurn(repo, { windowDays: 365 })).toBeNull()
  })

  it('ignores commits older than the window', async () => {
    commit({ 'a.ts': '1' }, 400)
    commit({ 'a.ts': '2' }, 300)
    commit({ 'a.ts': '3' }, 10)
    commit({ 'a.ts': '4' }, 5)

    const churn = await readChurn(repo, { windowDays: 30 })

    expect(churn?.counts.get('a.ts')).toBe(2)
  })

  it('returns nothing when the window is 0 (history turned off)', async () => {
    commit({ 'a.ts': '1' }, 3)
    commit({ 'a.ts': '2' }, 2)
    expect(await readChurn(repo, { windowDays: 0 })).toBeNull()
  })

  it('stops at the commit limit, keeping the most recent commits', async () => {
    commit({ 'a.ts': '1' }, 5)
    commit({ 'b.ts': '1' }, 4)
    commit({ 'c.ts': '1' }, 3)
    commit({ 'c.ts': '2' }, 2)

    const churn = await readChurn(repo, { windowDays: 365, maxCommits: 2 })

    expect(churn?.counts.get('c.ts')).toBe(2)
    expect(churn?.counts.has('a.ts')).toBe(false)
  })

  it('gives paths relative to a subfolder when the folder is inside a repository', async () => {
    commit({ 'packages/x/a.ts': '1', 'other/b.ts': '1' }, 5)
    commit({ 'packages/x/a.ts': '2', 'other/b.ts': '2' }, 4)
    commit({ 'other/b.ts': '3' }, 3)

    const churn = await readChurn(path.join(repo, 'packages/x'), { windowDays: 365 })

    expect(churn?.counts.get('a.ts')).toBe(2)
    expect([...(churn?.counts.keys() ?? [])]).toEqual(['a.ts'])
  })

  it('handles file names with spaces and non-ASCII characters', async () => {
    commit({ 'my file.ts': '1', 'café.ts': '1' }, 5)
    commit({ 'my file.ts': '2', 'café.ts': '2' }, 4)

    const churn = await readChurn(repo, { windowDays: 365 })

    expect(churn?.counts.get('my file.ts')).toBe(2)
    expect(churn?.counts.get('café.ts')).toBe(2)
  })

  it('does not count the boundary commit of a shallow history as a change to every file', async () => {
    commit({ 'a.ts': '1', 'b.ts': '1' }, 5)
    commit({ 'a.ts': '2' }, 4)
    commit({ 'a.ts': '3' }, 3)
    const shallow = fs.mkdtempSync(path.join(os.tmpdir(), 'shallow-'))
    try {
      git(
        [
          '-c',
          'protocol.file.allow=always',
          'clone',
          '-q',
          '--depth',
          '2',
          `file://${repo}`,
          shallow,
        ],
        os.tmpdir()
      )
      const churn = await readChurn(shallow, { windowDays: 365 })
      // Only the newest commit is a real change; the second is the cut-off boundary
      expect(churn).toBeNull()
    } finally {
      fs.rmSync(shallow, { recursive: true, force: true })
    }
  })

  it('does not run a command set in the repository configuration', async () => {
    commit({ 'a.ts': '1' }, 5)
    commit({ 'a.ts': '2' }, 4)
    const marker = path.join(repo, 'ran')
    git(['config', 'core.fsmonitor', `touch ${marker}; echo`])

    await readChurn(repo, { windowDays: 365 })

    expect(fs.existsSync(marker)).toBe(false)
  })
})
