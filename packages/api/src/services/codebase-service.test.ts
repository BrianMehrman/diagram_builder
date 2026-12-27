import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../database/query-utils', () => ({ runQuery: vi.fn() }))
vi.mock('../cache/cache-utils', () => ({
  get: vi.fn().mockResolvedValue(null),
  set: vi.fn().mockResolvedValue(undefined),
  invalidate: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('./graph-storage', () => ({ storeGraph: vi.fn(), deleteRepositoryGraph: vi.fn() }))
vi.mock('./parse-runner', () => ({
  runParseInChild: vi.fn(),
  ParseTimeoutError: class ParseTimeoutError extends Error {
    constructor(timeoutMs: number) {
      super(`Parsing timed out after ${Math.round(timeoutMs / 1000)} seconds and was stopped`)
    }
  },
}))

import { runParseInChild } from './parse-runner'
import { runQuery } from '../database/query-utils'
import { importCodebase } from './codebase-service'
import { storeGraph, deleteRepositoryGraph } from './graph-storage'
import { ParseTimeoutError } from './parse-runner'
import { ValidationError } from '../errors'

function fileNode(name: string, properties: Record<string, unknown> = {}) {
  return { id: `file:${name}`, type: 'file', metadata: { label: name, path: name, properties } }
}

describe('importCodebase', () => {
  beforeEach(() => {
    vi.mocked(runParseInChild).mockReset()
    vi.mocked(storeGraph).mockReset()
    vi.mocked(deleteRepositoryGraph).mockReset().mockResolvedValue(undefined)
    vi.mocked(runQuery)
      .mockReset()
      .mockResolvedValue([{ workspaceId: 'ws-1', id: 'ws-1' }])
  })

  it('records how many files could not be parsed', async () => {
    vi.mocked(runParseInChild).mockResolvedValue({
      nodes: [fileNode('a.ts'), fileNode('b.ts', { parseError: 'cannot parse' })],
      edges: [],
      metadata: { name: 'demo', rootPath: '/demo' },
    } as never)

    await importCodebase('ws-1', 'user-1', { source: '/demo', type: 'local' })

    await vi.waitFor(() => {
      const completed = vi
        .mocked(runQuery)
        .mock.calls.find(([, params]) => params?.['status'] === 'completed')
      expect(completed?.[1]).toMatchObject({ unparsedFileCount: 1 })
    })
  })

  describe('import source checks', () => {
    it('refuses a disallowed Git URL with a 400 and stores nothing', async () => {
      const result = importCodebase('ws-1', 'user-1', {
        source: 'https://evilgithub.com/a/b.git',
        type: 'git',
      })
      await expect(result).rejects.toBeInstanceOf(ValidationError)
      expect(runQuery).not.toHaveBeenCalled()
      expect(runParseInChild).not.toHaveBeenCalled()
    })

    it('refuses an SSH URL and a URL with credentials', async () => {
      for (const source of ['git@github.com:a/b.git', 'https://user:pw@github.com/a/b.git']) {
        await expect(importCodebase('ws-1', 'u', { source, type: 'git' })).rejects.toBeInstanceOf(
          ValidationError
        )
      }
      expect(runQuery).not.toHaveBeenCalled()
    })

    it('refuses a branch that starts with a dash', async () => {
      await expect(
        importCodebase('ws-1', 'u', {
          source: 'https://github.com/a/b.git',
          type: 'git',
          branch: '--upload-pack=x',
        })
      ).rejects.toBeInstanceOf(ValidationError)
    })

    it('hands the parser the URL without a trailing surprise, and the token separately', async () => {
      vi.mocked(runParseInChild).mockResolvedValue({
        nodes: [],
        edges: [],
        metadata: { name: 'x', rootPath: '/x' },
      } as never)
      await importCodebase('ws-1', 'u', {
        source: 'https://github.com/a/b.git',
        type: 'git',
        credentials: { type: 'oauth', token: 'tok-abc-123' },
      })
      await vi.waitFor(() => expect(runParseInChild).toHaveBeenCalled())
      const [config] = vi.mocked(runParseInChild).mock.calls[0] ?? []
      expect(config).toMatchObject({
        url: 'https://github.com/a/b.git',
        auth: { token: 'tok-abc-123' },
      })
    })
  })

  describe('failed imports', () => {
    const statusUpdates = () =>
      vi
        .mocked(runQuery)
        .mock.calls.filter(([, params]) => params?.['status'] === 'failed')
        .map(([, params]) => params)

    it('stores a failed status with the token removed from the error', async () => {
      vi.mocked(runParseInChild).mockRejectedValue(
        new Error('fatal: could not read from https://tok-abc-123@github.com/a/b.git')
      )
      await importCodebase('ws-1', 'u', {
        source: 'https://github.com/a/b.git',
        type: 'git',
        credentials: { type: 'oauth', token: 'tok-abc-123' },
      })
      await vi.waitFor(() => expect(statusUpdates()).toHaveLength(1))
      const error = String(statusUpdates()[0]?.['error'])
      expect(error).toContain('github.com')
      expect(error).not.toContain('tok-abc-123')
    })

    it('marks the codebase failed when the parse times out', async () => {
      vi.mocked(runParseInChild).mockRejectedValue(new ParseTimeoutError(1000))
      await importCodebase('ws-1', 'u', { source: '/demo', type: 'local' })
      await vi.waitFor(() => expect(statusUpdates()).toHaveLength(1))
      expect(String(statusUpdates()[0]?.['error'])).toMatch(/timed out/)
      expect(storeGraph).not.toHaveBeenCalled()
      expect(deleteRepositoryGraph).not.toHaveBeenCalled()
    })

    it('removes a partly written graph when storing fails', async () => {
      vi.mocked(runParseInChild).mockResolvedValue({
        nodes: [fileNode('a.ts')],
        edges: [],
        metadata: { name: 'demo', rootPath: '/demo' },
      } as never)
      vi.mocked(storeGraph).mockRejectedValue(new Error('neo4j went away'))
      await importCodebase('ws-1', 'u', { source: '/demo', type: 'local' })
      await vi.waitFor(() => expect(statusUpdates()).toHaveLength(1))
      expect(deleteRepositoryGraph).toHaveBeenCalledTimes(1)
      expect(statusUpdates()[0]?.['error']).toBe('neo4j went away')
    })
  })

  describe('progress', () => {
    it('still reports the import stages', async () => {
      vi.mocked(runParseInChild).mockResolvedValue({
        nodes: [fileNode('a.ts')],
        edges: [],
        metadata: { name: 'demo', rootPath: '/demo' },
      } as never)
      vi.mocked(storeGraph).mockResolvedValue(undefined as never)
      await importCodebase('ws-1', 'u', { source: '/demo', type: 'local' })
      await vi.waitFor(() => {
        const stages = vi
          .mocked(runQuery)
          .mock.calls.map(([, params]) => params?.['stage'])
          .filter(Boolean)
        expect(stages).toEqual(
          expect.arrayContaining(['cloning', 'parsing', 'graph-building', 'storing'])
        )
      })
    })
  })
})
