import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../database/query-utils', () => ({ runQuery: vi.fn() }))
vi.mock('../cache/cache-utils', () => ({
  get: vi.fn().mockResolvedValue(null),
  set: vi.fn().mockResolvedValue(undefined),
  invalidate: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('./graph-storage', () => ({ storeGraph: vi.fn(), deleteRepositoryGraph: vi.fn() }))
vi.mock('./parse-runner', () => ({
  runParseInChild: vi.fn(),
  ParseTimeoutError: class extends Error {},
}))

import { runParseInChild } from './parse-runner'
import { runQuery } from '../database/query-utils'
import { deleteRepositoryGraph, storeGraph } from './graph-storage'
import { deleteCodebase, importCodebase } from './codebase-service'
import { importScheduler } from './codebase-import'
import { resetApiConfig } from '../config'

const emptyGraph = { nodes: [], edges: [], metadata: { name: 'demo', rootPath: '/demo' } }

function gate() {
  let open: () => void = () => undefined
  const promise = new Promise<void>((resolve) => {
    open = resolve
  })
  return { promise, open }
}

/** Every `status` written for a codebase */
const statuses = (codebaseId: string): string[] =>
  vi
    .mocked(runQuery)
    .mock.calls.filter(([, params]) => params?.['codebaseId'] === codebaseId && params?.['status'])
    .map(([, params]) => String(params?.['status']))

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

describe('import lifecycle', () => {
  beforeEach(() => {
    process.env.IMPORT_CONCURRENCY = '1'
    resetApiConfig()
    vi.mocked(runParseInChild).mockReset()
    vi.mocked(storeGraph).mockReset()
    vi.mocked(deleteRepositoryGraph).mockReset().mockResolvedValue(undefined)
    vi.mocked(runQuery)
      .mockReset()
      .mockResolvedValue([{ workspaceId: 'ws-1', id: 'ws-1' }])
  })

  afterEach(async () => {
    await importScheduler.abortAll('deleted')
    delete process.env.IMPORT_CONCURRENCY
    resetApiConfig()
  })

  it('runs only IMPORT_CONCURRENCY imports at once; the others stay pending until their turn', async () => {
    const first = gate()
    vi.mocked(runParseInChild)
      .mockImplementationOnce(async () => {
        await first.promise
        return emptyGraph as never
      })
      .mockResolvedValue(emptyGraph as never)

    const a = await importCodebase('ws-1', 'u', { source: '/demo/a', type: 'local' })
    const b = await importCodebase('ws-1', 'u', { source: '/demo/b', type: 'local' })
    await settle()

    expect(runParseInChild).toHaveBeenCalledTimes(1)
    expect(a.status).toBe('pending')
    expect(b.status).toBe('pending')
    expect(statuses(a.id)).toContain('processing')
    expect(statuses(b.id)).toEqual([])

    first.open()
    await vi.waitFor(() => expect(statuses(b.id)).toContain('completed'))
    expect(runParseInChild).toHaveBeenCalledTimes(2)
  })

  it('marks the codebase failed, with the reason, when the parse is refused for a secret', async () => {
    const reason = 'Security violation: Secrets detected in a.ts (Stripe API Key at line 1)'
    vi.mocked(runParseInChild).mockRejectedValue(new Error(reason))

    const codebase = await importCodebase('ws-1', 'u', { source: '/demo/a', type: 'local' })
    await vi.waitFor(() => expect(statuses(codebase.id)).toContain('failed'))

    const written = vi.mocked(runQuery).mock.calls.map(([, params]) => params)
    expect(written).toContainEqual(expect.objectContaining({ status: 'failed', error: reason }))
    expect(storeGraph).not.toHaveBeenCalled()
  })

  it('deleting a codebase stops its running parse and writes nothing afterwards', async () => {
    vi.mocked(runParseInChild).mockImplementation(
      (_config, _name, options) =>
        new Promise((_resolve, reject) => {
          options.signal?.addEventListener('abort', () => reject(options.signal?.reason))
        })
    )
    const codebase = await importCodebase('ws-1', 'u', { source: '/demo/a', type: 'local' })
    await vi.waitFor(() => expect(runParseInChild).toHaveBeenCalled())

    await deleteCodebase('ws-1', codebase.id)

    expect(importScheduler.has(codebase.id)).toBe(false)
    expect(statuses(codebase.id)).not.toContain('failed')
    expect(statuses(codebase.id)).not.toContain('completed')
    expect(storeGraph).not.toHaveBeenCalled()
  })

  it('deleting a codebase while its graph is being stored removes the graph it began', async () => {
    vi.mocked(runParseInChild).mockResolvedValue(emptyGraph as never)
    const stored = gate()
    let staged = ''
    vi.mocked(storeGraph).mockImplementation(async (repositoryId, _ivm, onProgress) => {
      staged = repositoryId
      await stored.promise
      await onProgress?.({ percentage: 90, message: 'more' })
    })
    const codebase = await importCodebase('ws-1', 'u', { source: '/demo/a', type: 'local' })
    await vi.waitFor(() => expect(storeGraph).toHaveBeenCalled())

    const deleting = deleteCodebase('ws-1', codebase.id)
    stored.open()
    await deleting

    expect(deleteRepositoryGraph).toHaveBeenCalledWith(staged)
    expect(statuses(codebase.id)).not.toContain('completed')
  })

  it('stops by itself when its codebase was deleted elsewhere', async () => {
    vi.mocked(runParseInChild).mockResolvedValue(emptyGraph as never)
    let staged = ''
    vi.mocked(storeGraph).mockImplementation(async (repositoryId, _ivm, onProgress) => {
      staged = repositoryId
      await onProgress?.({ percentage: 90, message: 'more' })
    })
    // Progress writes find no codebase node once it is gone
    vi.mocked(runQuery).mockImplementation(async (query: string) =>
      query.includes('progressPercentage') ? [] : [{ workspaceId: 'ws-1', id: 'ws-1' }]
    )

    const codebase = await importCodebase('ws-1', 'u', { source: '/demo/a', type: 'local' })
    await vi.waitFor(() => expect(importScheduler.has(codebase.id)).toBe(false))

    expect(statuses(codebase.id)).not.toContain('completed')
    expect(staged === '' || vi.mocked(deleteRepositoryGraph).mock.calls.length > 0).toBe(true)
  })
})
