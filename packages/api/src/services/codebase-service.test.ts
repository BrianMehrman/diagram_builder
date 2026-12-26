import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../database/query-utils', () => ({ runQuery: vi.fn() }))
vi.mock('../cache/cache-utils', () => ({
  get: vi.fn().mockResolvedValue(null),
  set: vi.fn().mockResolvedValue(undefined),
  invalidate: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('./graph-storage', () => ({ storeGraph: vi.fn(), deleteRepositoryGraph: vi.fn() }))
vi.mock('@diagram-builder/parser', () => ({ runParserPipeline: vi.fn() }))

import { runParserPipeline } from '@diagram-builder/parser'
import { runQuery } from '../database/query-utils'
import { importCodebase } from './codebase-service'

function fileNode(name: string, properties: Record<string, unknown> = {}) {
  return { id: `file:${name}`, type: 'file', metadata: { label: name, path: name, properties } }
}

describe('importCodebase', () => {
  beforeEach(() => {
    vi.mocked(runQuery)
      .mockReset()
      .mockResolvedValue([{ workspaceId: 'ws-1', id: 'ws-1' }])
  })

  it('records how many files could not be parsed', async () => {
    vi.mocked(runParserPipeline).mockResolvedValue({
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
})
