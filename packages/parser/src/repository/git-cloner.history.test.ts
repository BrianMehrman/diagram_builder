import { describe, it, expect, vi, beforeEach } from 'vitest'

const clone = vi.fn()
vi.mock('simple-git', () => ({ simpleGit: () => ({ clone, remote: vi.fn() }) }))

import { cloneRepository } from './git-cloner'

beforeEach(() => {
  clone.mockReset()
})

describe('cloneRepository with history', () => {
  it('asks for a blobless clone limited by date, not by depth', async () => {
    clone.mockResolvedValue(undefined)

    await cloneRepository('https://github.com/o/r.git', { historyDays: 30, targetDir: '/tmp/x1' })

    const args = clone.mock.calls[0]?.[2] as string[]
    expect(args).toContain('--filter=blob:none')
    expect(args.some((a) => a.startsWith('--shallow-since='))).toBe(true)
    expect(args).not.toContain('--depth')
  })

  it('keeps the one-commit clone when no history is asked for', async () => {
    clone.mockResolvedValue(undefined)

    await cloneRepository('https://github.com/o/r.git', { targetDir: '/tmp/x2' })

    expect(clone.mock.calls[0]?.[2]).toEqual(['--depth', '1'])
  })

  it('falls back to one commit when the server cannot do a dated partial clone', async () => {
    clone
      .mockRejectedValueOnce(new Error('fatal: no commits selected for shallow requests'))
      .mockResolvedValueOnce(undefined)

    await cloneRepository('https://github.com/o/r.git', {
      historyDays: 30,
      branch: 'dev',
      targetDir: '/tmp/x3',
    })

    expect(clone).toHaveBeenCalledTimes(2)
    expect(clone.mock.calls[1]?.[2]).toEqual(['--branch', 'dev', '--depth', '1'])
  })

  it('does not retry an unrelated failure', async () => {
    clone.mockRejectedValue(new Error('fatal: Authentication failed'))

    await expect(
      cloneRepository('https://github.com/o/r.git', { historyDays: 30, targetDir: '/tmp/x4' })
    ).rejects.toThrow('Failed to clone')
    expect(clone).toHaveBeenCalledTimes(1)
  })
})
