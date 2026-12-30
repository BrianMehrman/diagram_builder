import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock Neo4j driver
const mockRun = vi.fn()
const mockClose = vi.fn()
const mockSession = { run: mockRun, close: mockClose }
const mockDriver = { session: vi.fn(() => mockSession) }

vi.mock('../database/neo4j-config', () => ({
  getDriver: vi.fn(() => mockDriver),
  closeDriver: vi.fn(),
}))

// Mock Redis cache — default: cache miss
const mockCacheGet = vi.fn().mockResolvedValue(null)
const mockCacheSet = vi.fn().mockResolvedValue(undefined)

vi.mock('../cache/cache-utils', () => ({
  get: (...args: unknown[]) => mockCacheGet(...args),
  set: (...args: unknown[]) => mockCacheSet(...args),
}))

import { getFullGraph, getParseResult } from './graph-service'

describe('getParseResult', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCacheGet.mockResolvedValue(null)
    mockCacheSet.mockResolvedValue(undefined)
  })

  it('returns null when no repository is found in Neo4j', async () => {
    // Repository query returns empty
    mockRun.mockResolvedValueOnce({ records: [] })
    const result = await getParseResult('unknown-repo')
    expect(result).toBeNull()
  })

  it('returns a ParseResult with graph, hierarchy, and tiers when graph exists', async () => {
    const makeRecord = (fields: Record<string, unknown>) => ({
      keys: Object.keys(fields),
      get: (key: string) => fields[key],
      toObject: () => fields,
    })

    // First call: repository metadata query
    mockRun.mockResolvedValueOnce({
      records: [
        makeRecord({
          id: 'repo-1',
          name: 'test-repo',
          rootPath: '/repos/test',
          repositoryUrl: null,
          branch: null,
          commit: null,
          parsedAt: new Date().toISOString(),
        }),
      ],
    })

    // Second call: nodes query (empty)
    mockRun.mockResolvedValueOnce({ records: [] })

    // Third call: edges query (empty)
    mockRun.mockResolvedValueOnce({ records: [] })

    const result = await getParseResult('repo-1')
    expect(result).not.toBeNull()
    expect(result).toHaveProperty('graph')
    expect(result).toHaveProperty('hierarchy')
    expect(result).toHaveProperty('tiers')
  })

  it('keeps the method names of an interface in the graph and in the tiers that hold it', async () => {
    const makeRecord = (fields: Record<string, unknown>) => ({
      keys: Object.keys(fields),
      get: (key: string) => fields[key],
      toObject: () => fields,
    })
    const node = (id: string, type: string, extra: Record<string, unknown> = {}) =>
      makeRecord({ id, type, label: id, path: 'a.ts', lod: 4, ...extra })
    mockRun.mockResolvedValueOnce({
      records: [
        makeRecord({
          id: 'repo-1',
          name: 'test-repo',
          rootPath: '/repos/test',
          parsedAt: new Date().toISOString(),
        }),
      ],
    })
    mockRun.mockResolvedValueOnce({
      records: [
        node('file:a.ts', 'file', { lod: 3 }),
        node('interface:a.ts:Shape', 'interface', {
          parentId: 'file:a.ts',
          methodCount: 2,
          interfaceMetadata: JSON.stringify({ properties: { methods: ['area', 'area'] } }),
        }),
      ],
    })
    mockRun.mockResolvedValueOnce({ records: [] })

    const result = await getParseResult('repo-1')
    const methodsIn = (graph: { nodes: Array<{ id: string; metadata: unknown }> }) =>
      (
        graph.nodes.find(({ id }) => id === 'interface:a.ts:Shape')?.metadata as
          | { properties?: { methods?: string[] } }
          | undefined
      )?.properties?.methods
    expect(methodsIn(result!.graph)).toEqual(['area', 'area'])
    const holding = Object.values(result!.tiers).filter((tier) => methodsIn(tier) !== undefined)
    expect(holding.length).toBeGreaterThan(0)
    for (const tier of holding) expect(methodsIn(tier)).toEqual(['area', 'area'])
  })

  it('puts the stored detail of methods, functions and files into their properties', async () => {
    const makeRecord = (fields: Record<string, unknown>) => ({
      keys: Object.keys(fields),
      get: (key: string) => fields[key],
      toObject: () => fields,
    })
    const node = (id: string, type: string, extra: Record<string, unknown> = {}) =>
      makeRecord({ id, type, label: id, path: 'a.ts', lod: 4, ...extra })
    const detail = (properties: unknown) => JSON.stringify({ label: 'x', properties })
    mockRun.mockResolvedValueOnce({
      records: [makeRecord({ id: 'repo-1', name: 'r', rootPath: '/r', parsedAt: 'now' })],
    })
    mockRun.mockResolvedValueOnce({
      records: [
        node('file:a.ts', 'file', {
          lod: 3,
          detailMetadata: detail({
            metrics: {
              loc: 9,
              classCount: 1,
              functionCount: 1,
              averageComplexity: 1,
              maxComplexity: 2,
              maxNestingDepth: 1,
            },
          }),
        }),
        node('method:a.ts:A.run', 'method', {
          parentId: 'file:a.ts',
          visibility: 'public',
          detailMetadata: detail({
            parameters: 2,
            returnType: 'Promise<void>',
            isAsync: true,
            isStatic: 'nope',
            visibility: 'private',
          }),
        }),
        node('function:a.ts:go', 'function', {
          parentId: 'file:a.ts',
          detailMetadata: detail({ parameters: 0, isGenerator: true }),
        }),
        node('method:a.ts:A.broken', 'method', {
          parentId: 'file:a.ts',
          detailMetadata: '{"properties": {',
        }),
      ],
    })
    mockRun.mockResolvedValueOnce({ records: [] })

    const graph = await getFullGraph('repo-1')
    const props = (id: string) =>
      graph?.nodes.find((n) => n.id === id)?.metadata.properties as Record<string, unknown>
    expect(props('method:a.ts:A.run')).toEqual({
      visibility: 'public',
      parameters: 2,
      returnType: 'Promise<void>',
      isAsync: true,
    })
    expect(props('function:a.ts:go')).toEqual({ parameters: 0, isGenerator: true })
    expect(props('file:a.ts')).toHaveProperty('metrics.loc', 9)
    expect(props('method:a.ts:A.broken')).toEqual({})
    const nodesQuery = String(mockRun.mock.calls[1]?.[0])
    expect(nodesQuery).toContain("n.type IN ['method', 'function', 'file']")
  })

  it('returns cached ParseResult without hitting Neo4j', async () => {
    const cachedResult = { graph: {}, hierarchy: {}, tiers: {} }
    mockCacheGet.mockResolvedValueOnce(cachedResult)

    const result = await getParseResult('repo-1')
    expect(result).toEqual(cachedResult)
    expect(mockRun).not.toHaveBeenCalled()
  })
})

// A graph cached before the interfaces carried their method names has no names. The cache keeps
// it for REDIS_TTL seconds (300 by default); a new key version makes the API ask Neo4j instead.
describe('cached graphs from before the method names', () => {
  const OLD_KEYS = ['diagram-builder:graph:repo-1', 'diagram-builder:parse-result:repo-1']

  beforeEach(() => {
    vi.clearAllMocks()
    mockCacheGet.mockImplementation(async (key: string) =>
      OLD_KEYS.includes(key) ? { graph: {}, hierarchy: {}, tiers: {}, nodes: [] } : null
    )
    mockRun.mockResolvedValue({ records: [] })
  })

  it('does not serve the full graph cached under the old key', async () => {
    expect(await getFullGraph('repo-1')).toBeNull()
    expect(mockRun).toHaveBeenCalled()
    expect(mockCacheGet.mock.calls.map(([key]) => key)).not.toContain(OLD_KEYS[0])
  })

  it('does not serve the parse result cached under the old key', async () => {
    expect(await getParseResult('repo-1')).toBeNull()
    expect(mockRun).toHaveBeenCalled()
    expect(mockCacheGet.mock.calls.map(([key]) => key)).not.toContain(OLD_KEYS[1])
  })
})
