/**
 * Runs against a real Neo4j, because these behaviours live in Cypher.
 * Skipped unless NEO4J_INTEGRATION=1 (start one with: docker compose --profile infra up -d neo4j).
 */
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { v4 as uuidv4 } from 'uuid'
import type { IVMGraph } from '@diagram-builder/core'

vi.mock('../cache/cache-utils', () => ({
  get: vi.fn().mockResolvedValue(null),
  set: vi.fn().mockResolvedValue(undefined),
  invalidate: vi.fn().mockResolvedValue(undefined),
}))

import { initializeDatabase } from '../database/init-db'
import { closeDriver } from '../database/neo4j-config'
import { runQuery } from '../database/query-utils'
import { deleteRepositoryGraph, storeGraph } from './graph-storage'
import { getFullGraph } from './graph-service'
import { getCodebaseById, listWorkspaceCodebases, updateCodebaseStatus } from './codebase-service'

const FILE = 'file:/it/a.ts'
const CLASS = 'class:/it/a.ts:A'
const METHOD = 'method:/it/a.ts:A.run'

function sampleGraph(): IVMGraph {
  const position = { x: 0, y: 0, z: 0 }
  return {
    nodes: [
      {
        id: FILE,
        type: 'file',
        position,
        lod: 1,
        metadata: { label: 'a.ts', path: '/it/a.ts', loc: 12, complexity: 0 },
      },
      {
        id: CLASS,
        type: 'class',
        position,
        lod: 2,
        metadata: {
          label: 'A',
          path: '/it/a.ts',
          loc: 10,
          complexity: 3,
          location: { startLine: 1, endLine: 10 },
          properties: { isAbstract: true, methodCount: 1 },
        },
      },
      {
        id: METHOD,
        type: 'method',
        position,
        lod: 3,
        parentId: CLASS,
        metadata: { label: 'A.run', path: '/it/a.ts', properties: { visibility: 'public' } },
      },
    ],
    edges: [
      { id: 'e-exports', source: FILE, target: CLASS, type: 'exports', lod: 2, metadata: {} },
      { id: 'e-contains', source: CLASS, target: METHOD, type: 'contains', lod: 3, metadata: {} },
      { id: 'e-calls', source: METHOD, target: CLASS, type: 'calls', lod: 3, metadata: {} },
    ],
    metadata: {
      name: 'it',
      schemaVersion: '1.0.0',
      generatedAt: new Date().toISOString(),
      rootPath: '/it',
      stats: {
        totalNodes: 3,
        totalEdges: 3,
        nodesByType: {} as IVMGraph['metadata']['stats']['nodesByType'],
        edgesByType: {} as IVMGraph['metadata']['stats']['edgesByType'],
      },
      languages: [],
    },
    bounds: { min: position, max: position },
  }
}

describe.skipIf(process.env.NEO4J_INTEGRATION !== '1')('graph storage (real Neo4j)', () => {
  let repoA: string
  let repoB: string

  async function createRepo(): Promise<string> {
    const id = uuidv4()
    await runQuery('CREATE (:Repository {id: $id, name: "it", rootPath: "/it"})', { id })
    return id
  }

  beforeAll(async () => {
    await initializeDatabase()
  })
  beforeEach(async () => {
    repoA = await createRepo()
    repoB = await createRepo()
  })
  afterEach(async () => {
    await deleteRepositoryGraph(repoA)
    await deleteRepositoryGraph(repoB)
  })
  afterAll(async () => {
    await closeDriver()
  })

  it('returns each node and edge once, with its stored id', async () => {
    await storeGraph(repoA, sampleGraph())
    const graph = await getFullGraph(repoA)
    expect(graph?.nodes.map((n) => n.id).sort()).toEqual([CLASS, FILE, METHOD])
    expect(graph?.edges.map((e) => e.id).sort()).toEqual(['e-calls', 'e-exports'])
  })

  it('stores a method-to-method call and reads it back with its uncertain flag', async () => {
    const graph = sampleGraph()
    const other = 'method:/it/a.ts:A.step'
    graph.nodes.push({
      id: other,
      type: 'method',
      position: { x: 0, y: 0, z: 0 },
      lod: 3,
      parentId: CLASS,
      metadata: { label: 'A.step', path: '/it/a.ts' },
    })
    graph.edges.push({
      id: 'e-method-call',
      source: METHOD,
      target: other,
      type: 'calls',
      lod: 3,
      metadata: { properties: { callee: 'step', line: 4, uncertain: true } },
    })
    await storeGraph(repoA, graph)
    const edge = (await getFullGraph(repoA))?.edges.find((e) => e.id === 'e-method-call')
    expect(edge).toMatchObject({ source: METHOD, target: other, type: 'calls' })
    expect(edge?.metadata.properties).toEqual({ callee: 'step', line: 4, uncertain: true })
  })

  it('round-trips code metrics, keeping zeros and omitting absent values', async () => {
    await storeGraph(repoA, sampleGraph())
    const nodes = (await getFullGraph(repoA))?.nodes ?? []
    const byId = new Map(nodes.map((n) => [n.id, n.metadata]))
    expect(byId.get(FILE)).toMatchObject({ loc: 12, complexity: 0 })
    expect(byId.get(CLASS)).toMatchObject({
      loc: 10,
      complexity: 3,
      location: { startLine: 1, endLine: 10 },
      properties: { isAbstract: true, methodCount: 1 },
    })
    expect(byId.get(METHOD)).not.toHaveProperty('loc')
    expect(byId.get(METHOD)).not.toHaveProperty('location')
  })

  it('round-trips indicator data: false and 0 are kept, absent stays absent', async () => {
    const graph = sampleGraph()
    const [file, cls, method] = graph.nodes
    file!.metadata.properties = { isExported: true, changeCount: 0, testCoverage: 0 }
    cls!.metadata.properties = {
      ...cls!.metadata.properties,
      isExported: false,
      isDeprecated: true,
      changeCount: 7,
      testCoverage: 62.5,
    }
    method!.metadata.properties = { visibility: 'public', isDeprecated: false }
    await storeGraph(repoA, graph)

    const byId = new Map(((await getFullGraph(repoA))?.nodes ?? []).map((n) => [n.id, n.metadata]))

    expect(byId.get(FILE)?.properties).toMatchObject({
      isExported: true,
      changeCount: 0,
      testCoverage: 0,
    })
    expect(byId.get(CLASS)?.properties).toMatchObject({
      isExported: false,
      isDeprecated: true,
      changeCount: 7,
      testCoverage: 62.5,
    })
    expect(byId.get(METHOD)?.properties).toMatchObject({ isDeprecated: false })
    expect(byId.get(METHOD)?.properties).not.toHaveProperty('changeCount')
    expect(byId.get(METHOD)?.properties).not.toHaveProperty('testCoverage')
    expect(byId.get(FILE)?.properties).not.toHaveProperty('isDeprecated')
  })

  it('round-trips libraries, interfaces, enums and variables, and deletes them', async () => {
    const position = { x: 0, y: 0, z: 0 }
    const properties = {
      isExternal: true,
      isBuiltin: false,
      infrastructureType: 'api',
      packageVersion: '^5.0.0',
    }
    const graph = sampleGraph()
    graph.nodes.push(
      {
        id: 'external:express',
        type: 'module',
        position,
        lod: 2,
        metadata: { label: 'express', path: 'express', properties },
      },
      ...(['interface', 'enum', 'variable'] as const).map((type) => ({
        id: `${type}:/it/a.ts:X`,
        type,
        position,
        lod: 4 as const,
        parentId: FILE,
        metadata: { label: 'X', path: '/it/a.ts', properties: { isExported: true } },
      }))
    )
    graph.edges.push({
      id: 'to-express',
      source: FILE,
      target: 'external:express',
      type: 'imports',
      lod: 3,
      metadata: {},
    })
    await storeGraph(repoA, graph)

    const stored = await getFullGraph(repoA)
    const find = (id: string) => stored?.nodes.find((n) => n.id === id)
    expect(find('external:express')).toMatchObject({ type: 'module', metadata: { properties } })
    for (const type of ['interface', 'enum', 'variable']) {
      expect(find(`${type}:/it/a.ts:X`)).toMatchObject({ type, parentId: FILE })
    }
    expect(stored?.edges.map((e) => e.id)).toContain('to-express')

    await deleteRepositoryGraph(repoA)
    const [left] = await runQuery<{ count: unknown }>(
      'MATCH (n {repositoryId: $repoA}) RETURN toString(count(n)) AS count',
      { repoA }
    )
    expect(left?.count).toBe('0')
  })

  it('returns the method names of an interface, and nothing for other nodes or bad data', async () => {
    const position = { x: 0, y: 0, z: 0 }
    const named = (id: string, type: 'interface' | 'class', methods: unknown) => ({
      id,
      type,
      position,
      lod: 4 as const,
      parentId: FILE,
      metadata: {
        label: id,
        path: '/it/a.ts',
        properties: { methodCount: 3, methods },
      },
    })
    const graph = sampleGraph()
    graph.nodes.push(
      named('interface:/it/a.ts:Shape', 'interface', ['area', 'perimeter', 'area']),
      named('interface:/it/a.ts:NotAList', 'interface', 'area'),
      named('interface:/it/a.ts:BadItem', 'interface', ['area', 7]),
      named('class:/it/a.ts:Other', 'class', ['not', 'for', 'classes'])
    )
    await storeGraph(repoA, graph)
    // A node stored with unreadable metadata text
    await runQuery(
      `MATCH (n:Interface {repositoryId: $repoA, id: 'interface:/it/a.ts:NotAList'})
       SET n.metadata = '{"properties": {'`,
      { repoA }
    )

    const byId = new Map(((await getFullGraph(repoA))?.nodes ?? []).map((n) => [n.id, n]))
    const methodsOf = (id: string) => byId.get(id)?.metadata.properties?.methods
    expect(methodsOf('interface:/it/a.ts:Shape')).toEqual(['area', 'perimeter', 'area'])
    expect(methodsOf('interface:/it/a.ts:NotAList')).toBeUndefined()
    expect(methodsOf('interface:/it/a.ts:BadItem')).toBeUndefined()
    // Classes have method nodes; their names are not sent along
    expect(methodsOf('class:/it/a.ts:Other')).toBeUndefined()
    expect(byId.get('interface:/it/a.ts:Shape')?.metadata.properties?.methodCount).toBe(3)
  })

  it('returns the stored parameters, return type and flags of methods, functions and files', async () => {
    const position = { x: 0, y: 0, z: 0 }
    const metrics = {
      loc: 12,
      classCount: 1,
      functionCount: 1,
      averageComplexity: 1.5,
      maxComplexity: 3,
      maxNestingDepth: 2,
    }
    const graph = sampleGraph()
    const run = graph.nodes.find((n) => n.id === METHOD)!
    run.metadata.properties = {
      visibility: 'public',
      parameters: 2,
      returnType: 'Promise<void>',
      isStatic: true,
      isAsync: true,
      isGenerator: false,
      isConstructor: false,
      secret: 'not whitelisted',
    }
    graph.nodes.find((n) => n.id === FILE)!.metadata.properties = { metrics, parseError: 'boom' }
    graph.nodes.push({
      id: 'function:/it/a.ts:go',
      type: 'function',
      position,
      lod: 3,
      parentId: FILE,
      metadata: {
        label: 'go',
        path: '/it/a.ts',
        properties: { parameters: 0, isAsync: false, isGenerator: true },
      },
    })
    await storeGraph(repoA, graph)

    const byId = new Map(((await getFullGraph(repoA))?.nodes ?? []).map((n) => [n.id, n]))
    expect(byId.get(METHOD)?.metadata.properties).toEqual({
      visibility: 'public',
      parameters: 2,
      returnType: 'Promise<void>',
      isStatic: true,
      isAsync: true,
      isGenerator: false,
      isConstructor: false,
    })
    expect(byId.get('function:/it/a.ts:go')?.metadata.properties).toEqual({
      parameters: 0,
      isAsync: false,
      isGenerator: true,
    })
    expect(byId.get(FILE)?.metadata.properties).toEqual({ metrics, parseError: 'boom' })
    // A class sends no stored text
    expect(byId.get(CLASS)?.metadata.properties).not.toHaveProperty('secret')
  })

  it('counts total lines once when classes sit inside files', async () => {
    await storeGraph(repoA, sampleGraph())
    expect((await getFullGraph(repoA))?.metadata.stats.totalLoc).toBe(12)
  })

  it('keeps a second import of the same source intact when the first is deleted', async () => {
    await storeGraph(repoA, sampleGraph())
    await storeGraph(repoB, sampleGraph())
    await deleteRepositoryGraph(repoA)
    expect(await getFullGraph(repoA)).toBeNull()
    const survivor = await getFullGraph(repoB)
    expect(survivor?.nodes).toHaveLength(3)
    expect(survivor?.edges).toHaveLength(2)
  })

  it('spares nodes that imports made before this fix still share', async () => {
    const id = `file:/it/legacy-${repoA}`
    await runQuery(
      `MATCH (a:Repository {id: $repoA}), (b:Repository {id: $repoB})
       CREATE (n:File {id: $id, type: 'file', label: 'x', path: 'x'})
       CREATE (a)-[:CONTAINS]->(n) CREATE (b)-[:CONTAINS]->(n)`,
      { repoA, repoB, id }
    )
    await deleteRepositoryGraph(repoA)
    expect((await getFullGraph(repoB))?.nodes.map((n) => n.id)).toEqual([id])
  })

  it('stores how many files could not be parsed, and clears it on the next import', async () => {
    const workspaceId = uuidv4()
    const codebaseId = uuidv4()
    await runQuery(
      `CREATE (w:Workspace {id: $workspaceId})-[:CONTAINS]->
              (:Codebase {id: $codebaseId, workspaceId: $workspaceId, status: 'processing'})`,
      { workspaceId, codebaseId }
    )
    try {
      await updateCodebaseStatus(codebaseId, { status: 'completed', unparsedFileCount: 2 })
      expect((await getCodebaseById(workspaceId, codebaseId)).unparsedFileCount).toBe(2)
      expect((await listWorkspaceCodebases(workspaceId))[0]?.unparsedFileCount).toBe(2)

      await updateCodebaseStatus(codebaseId, { status: 'processing' })
      expect(await getCodebaseById(workspaceId, codebaseId)).not.toHaveProperty('unparsedFileCount')
    } finally {
      await runQuery('MATCH (n) WHERE n.id IN [$workspaceId, $codebaseId] DETACH DELETE n', {
        workspaceId,
        codebaseId,
      })
    }
  })

  it('deletes a repository that has no nodes', async () => {
    await deleteRepositoryGraph(repoA)
    expect(await getFullGraph(repoA)).toBeNull()
  })

  it('replaces the old id-only constraints, which would reject a second import', async () => {
    // Interface, because real imports in a dev database would block this on File
    await runQuery(
      'CREATE CONSTRAINT legacy_id IF NOT EXISTS FOR (n:Interface) REQUIRE n.id IS UNIQUE'
    )
    await initializeDatabase()
    const rows = await runQuery<{ name: string }>(
      "SHOW CONSTRAINTS YIELD name, labelsOrTypes, properties WHERE labelsOrTypes = ['Interface'] AND properties = ['id'] RETURN name"
    )
    expect(rows).toEqual([])
  })
})
