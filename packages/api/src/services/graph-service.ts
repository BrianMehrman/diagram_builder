/**
 * Graph Query Service
 *
 * Business logic for retrieving graph data from Neo4j
 * Implements caching for performance optimization
 */

import { logger } from '../logger'
import { runQuery } from '../database/query-utils'
import { buildCacheKey } from '../cache/cache-keys'
import { readInterfaceMethods } from './interface-methods'
import { readNodeDetailProperties } from './node-detail-properties'
import * as cache from '../cache/cache-utils'
import { withSpan, dbQueryDuration } from '../observability/instrumentation'
import { buildParseResult } from '@diagram-builder/parser'
import type {
  IVMGraph,
  IVMNode,
  IVMEdge,
  GraphStats,
  NodeType,
  EdgeType,
  LODLevel,
  BoundingBox,
  ParseResult,
} from '@diagram-builder/core'

/**
 * Simplified node structure from Neo4j
 */
interface Neo4jNode {
  id: string
  type: NodeType | 'abstract_class'
  label: string
  path: string
  x?: number
  y?: number
  z?: number
  lod?: LODLevel
  parentId?: string
  language?: string
  loc?: number
  complexity?: number
  dependencyCount?: number
  dependentCount?: number
  startLine?: number
  endLine?: number
  startColumn?: number
  endColumn?: number
  visibility?: string
  methodCount?: number
  isExternal?: boolean
  depth?: number
  isAbstract?: boolean
  hasNestedTypes?: boolean
  isDeprecated?: boolean
  isExported?: boolean
  changeCount?: number
  testCoverage?: number
  infrastructureType?: string
  packageVersion?: string
  isBuiltin?: boolean
  properties?: Record<string, unknown>
  /** The stored metadata as JSON text: asked for interfaces only, for their method names */
  interfaceMetadata?: string
  /** The stored metadata as JSON text, for methods, functions and files */
  detailMetadata?: string
}

/**
 * Simplified edge structure from Neo4j
 */
interface Neo4jEdge {
  id: string
  source: string
  target: string
  type: EdgeType
  lod?: LODLevel
  label?: string
  weight?: number
  circular?: boolean
  reference?: string
  properties?: Record<string, unknown>
  /** The edge's stored metadata, as JSON text */
  metadata?: string
}

/** Reads the custom properties (such as a call's `uncertain` flag) out of an edge's stored metadata */
function edgeProperties(edge: Neo4jEdge): Record<string, unknown> | undefined {
  if (edge.properties) return edge.properties
  if (!edge.metadata) return undefined
  try {
    const parsed = JSON.parse(edge.metadata) as { properties?: Record<string, unknown> }
    return parsed.properties && Object.keys(parsed.properties).length > 0
      ? parsed.properties
      : undefined
  } catch {
    return undefined
  }
}

/**
 * Version of what the full graph holds, in the key of the cached graph and parse result. Raise
 * it when the graph gains data: what an older API cached under the old key (it lives for
 * REDIS_TTL seconds, 5 minutes by default) is then never served.
 * v2: interfaces carry their method names in `properties.methods`.
 * v3: methods, functions and files carry their stored detail (parameters, flags, metrics).
 */
const GRAPH_SHAPE = 'v3'

/**
 * Runs a Neo4j query wrapped in an OTEL span, recording duration to dbQueryDuration histogram.
 */
async function tracedRunQuery<T>(
  operation: string,
  query: string,
  params: Record<string, unknown>
): Promise<T[]> {
  return withSpan('neo4j.query', { 'db.operation': operation }, async (_span) => {
    const start = Date.now()
    const result = await runQuery<T>(query, params)
    dbQueryDuration.record((Date.now() - start) / 1000, { operation })
    return result
  })
}

/**
 * Neo4j returns null for absent properties; the IVM types expect them to be missing.
 */
function withoutNulls<T extends object>(row: T): T {
  return Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null)) as T
}

/**
 * Repository metadata from Neo4j
 */
interface Neo4jRepository {
  id: string
  name: string
  rootPath: string
  repositoryUrl?: string
  branch?: string
  commit?: string
  parsedAt?: string
}

/**
 * Get full graph for a repository
 * Returns complete IVM structure with all nodes and edges
 *
 * @param repoId - Repository ID
 * @returns Complete IVM graph
 */
export async function getFullGraph(repoId: string): Promise<IVMGraph | null> {
  const start = Date.now()
  logger.debug('getFullGraph start', { repoId })
  try {
    // Check cache first
    const cacheKey = buildCacheKey('graph', `${repoId}:${GRAPH_SHAPE}`)
    const cached = await cache.get<IVMGraph>(cacheKey)
    if (cached) {
      logger.debug('getFullGraph cache hit', { repoId, durationMs: Date.now() - start })
      return cached
    }

    // Query repository metadata
    const repoQuery = `
    MATCH (r:Repository {id: $repoId})
    RETURN r.id as id, r.name as name, r.rootPath as rootPath,
           r.repositoryUrl as repositoryUrl, r.branch as branch,
           r.commit as commit, r.parsedAt as parsedAt
  `
    const repoResults = await tracedRunQuery<Neo4jRepository>('getFullGraph.repo', repoQuery, {
      repoId,
    })

    if (!repoResults || repoResults.length === 0) {
      return null
    }

    const repo = repoResults[0]
    if (!repo) return null

    // Query all nodes for this repository
    const nodesQuery = `
    MATCH (r:Repository {id: $repoId})-[:CONTAINS*]->(n)
    WITH DISTINCT n
    RETURN n.id as id, n.type as type, n.label as label, n.path as path,
           n.x as x, n.y as y, n.z as z, n.lod as lod, n.parentId as parentId,
           n.language as language, n.loc as loc, n.complexity as complexity,
           n.dependencyCount as dependencyCount, n.dependentCount as dependentCount,
           n.startLine as startLine, n.endLine as endLine,
           n.startColumn as startColumn, n.endColumn as endColumn,
           n.visibility as visibility, n.methodCount as methodCount,
           n.isExternal as isExternal, n.depth as depth,
           n.isAbstract as isAbstract, n.hasNestedTypes as hasNestedTypes,
           n.isDeprecated as isDeprecated, n.isExported as isExported,
           n.changeCount as changeCount, n.testCoverage as testCoverage,
           n.infrastructureType as infrastructureType,
           n.packageVersion as packageVersion, n.isBuiltin as isBuiltin,
           n.properties as properties,
           CASE WHEN n.type = 'interface' THEN n.metadata END as interfaceMetadata,
           CASE WHEN n.type IN ['method', 'function', 'file'] THEN n.metadata END as detailMetadata
  `
    const nodeResults = await tracedRunQuery<Neo4jNode>('getFullGraph.nodes', nodesQuery, {
      repoId,
    })

    // Query all edges for this repository
    const edgesQuery = `
    MATCH (r:Repository {id: $repoId})-[:CONTAINS*]->(source)
    WITH DISTINCT source
    MATCH (source)-[e]->(target)
    WHERE type(e) IN ['IMPORTS', 'EXPORTS', 'EXTENDS', 'IMPLEMENTS', 'CALLS', 'USES', 'DEPENDS_ON', 'TYPE_OF', 'RETURNS', 'PARAMETER_OF']
    RETURN coalesce(e.id, elementId(e)) as id, source.id as source, target.id as target,
           toLower(type(e)) as type, e.lod as lod, e.label as label,
           e.weight as weight, e.circular as circular, e.reference as reference,
           e.properties as properties, e.metadata as metadata
  `
    const edgeResults = await tracedRunQuery<Neo4jEdge>('getFullGraph.edges', edgesQuery, {
      repoId,
    })

    // Transform Neo4j results to graph format
    const nodes = nodeResults.map(withoutNulls).map((node) => {
      const nodeType = node.type === 'abstract_class' ? 'class' : node.type
      const isAbstract = node.isAbstract || node.type === 'abstract_class' || undefined
      const methods = readInterfaceMethods(node.interfaceMetadata)

      return {
        id: node.id,
        type: nodeType,
        position: { x: node.x ?? 0, y: node.y ?? 0, z: node.z ?? 0 },
        lod: node.lod ?? 3,
        ...(node.parentId && { parentId: node.parentId }),
        metadata: {
          label: node.label,
          path: node.path,
          ...(node.language && { language: node.language }),
          ...(node.loc !== undefined && { loc: node.loc }),
          ...(node.complexity !== undefined && { complexity: node.complexity }),
          ...(node.dependencyCount !== undefined && { dependencyCount: node.dependencyCount }),
          ...(node.dependentCount !== undefined && { dependentCount: node.dependentCount }),
          ...(node.startLine !== undefined &&
            node.endLine !== undefined && {
              location: {
                startLine: node.startLine,
                endLine: node.endLine,
                ...(node.startColumn !== undefined && { startColumn: node.startColumn }),
                ...(node.endColumn !== undefined && { endColumn: node.endColumn }),
              },
            }),
          properties: {
            ...(node.isExternal !== undefined && { isExternal: node.isExternal }),
            ...(node.depth !== undefined && { depth: node.depth }),
            ...(node.methodCount !== undefined && { methodCount: node.methodCount }),
            ...(methods && { methods }),
            ...(isAbstract !== undefined && { isAbstract }),
            ...(node.hasNestedTypes !== undefined && { hasNestedTypes: node.hasNestedTypes }),
            ...(node.visibility !== undefined && { visibility: node.visibility }),
            ...(node.isDeprecated !== undefined && { isDeprecated: node.isDeprecated }),
            ...(node.isExported !== undefined && { isExported: node.isExported }),
            ...(node.changeCount !== undefined && { changeCount: node.changeCount }),
            ...(node.testCoverage !== undefined && { testCoverage: node.testCoverage }),
            ...(node.infrastructureType !== undefined && {
              infrastructureType: node.infrastructureType,
            }),
            ...(node.packageVersion !== undefined && { packageVersion: node.packageVersion }),
            ...(node.isBuiltin !== undefined && { isBuiltin: node.isBuiltin }),
            ...readNodeDetailProperties(node.detailMetadata, nodeType),
            ...(node.properties ?? {}),
          },
        },
      }
    })

    const edges: IVMEdge[] = edgeResults.map(withoutNulls).map((edge) => {
      const props = edgeProperties(edge)
      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: edge.type,
        lod: edge.lod ?? 3,
        metadata: {
          ...(edge.label && { label: edge.label }),
          ...(edge.weight !== undefined && { weight: edge.weight }),
          ...(edge.circular !== undefined && { circular: edge.circular }),
          ...(edge.reference && { reference: edge.reference }),
          ...(props && { properties: props }),
        },
      }
    })

    // Calculate statistics
    const stats = calculateGraphStats(nodes, edges)

    // Calculate bounding box
    const bounds = calculateBoundingBox(nodes)

    // Extract unique languages
    const languages = [
      ...new Set(nodes.map((n) => n.metadata.language).filter((l): l is string => l !== undefined)),
    ]

    // Build complete IVM graph
    const graph: IVMGraph = {
      nodes,
      edges,
      metadata: {
        name: repo.name,
        schemaVersion: '1.0.0',
        generatedAt: repo.parsedAt ?? new Date().toISOString(),
        rootPath: repo.rootPath,
        ...(repo.repositoryUrl && { repositoryUrl: repo.repositoryUrl }),
        ...(repo.branch && { branch: repo.branch }),
        ...(repo.commit && { commit: repo.commit }),
        stats,
        languages,
      },
      bounds,
    }

    // Cache the result
    await cache.set(cacheKey, graph)

    logger.info('getFullGraph complete', {
      repoId,
      nodeCount: graph.nodes.length,
      edgeCount: graph.edges.length,
      durationMs: Date.now() - start,
    })
    return graph
  } catch (err) {
    logger.error('getFullGraph failed', {
      category: 'neo4j',
      repoId,
      error: (err as Error).message,
      stack: (err as Error).stack,
    })
    throw err
  }
}

/**
 * Get ParseResult for a repository — full graph + GroupHierarchy + pre-computed tiers
 *
 * @param repoId - Repository ID
 * @returns ParseResult with graph, hierarchy, and tiers, or null if not found
 */
export async function getParseResult(repoId: string): Promise<ParseResult | null> {
  const start = Date.now()
  logger.debug('getParseResult start', { repoId })
  try {
    const cacheKey = buildCacheKey('parse-result', `${repoId}:${GRAPH_SHAPE}`)
    const cached = await cache.get<ParseResult>(cacheKey)
    if (cached) {
      logger.debug('getParseResult cache hit', { repoId, durationMs: Date.now() - start })
      return cached
    }

    const graph = await getFullGraph(repoId)
    if (!graph) {
      logger.info('getParseResult not found', { repoId, durationMs: Date.now() - start })
      return null
    }

    const result = buildParseResult(graph)
    await cache.set(cacheKey, result)
    logger.info('getParseResult complete', { repoId, durationMs: Date.now() - start })
    return result
  } catch (err) {
    logger.error('getParseResult failed', {
      category: 'neo4j',
      repoId,
      error: (err as Error).message,
      stack: (err as Error).stack,
    })
    throw err
  }
}

/**
 * Get details for a specific node
 *
 * @param repoId - Repository ID
 * @param nodeId - Node ID
 * @returns Node details or null if not found
 */
export async function getNodeDetails(repoId: string, nodeId: string): Promise<IVMNode | null> {
  const start = Date.now()
  logger.debug('getNodeDetails start', { repoId, nodeId })
  try {
    // Check cache first
    const cacheKey = buildCacheKey('graph', `${repoId}:node:${nodeId}`)
    const cached = await cache.get<IVMNode>(cacheKey)
    if (cached) {
      logger.debug('getNodeDetails cache hit', { repoId, nodeId, durationMs: Date.now() - start })
      return cached
    }

    // Query node with repository validation
    const query = `
    MATCH (r:Repository {id: $repoId})-[:CONTAINS*]->(n {id: $nodeId})
    RETURN n.id as id, n.type as type, n.label as label, n.path as path,
           n.x as x, n.y as y, n.z as z, n.lod as lod, n.parentId as parentId,
           n.language as language, n.loc as loc, n.complexity as complexity,
           n.dependencyCount as dependencyCount, n.dependentCount as dependentCount,
           n.startLine as startLine, n.endLine as endLine,
           n.startColumn as startColumn, n.endColumn as endColumn,
           n.properties as properties
  `
    const results = await tracedRunQuery<Neo4jNode>('getNodeDetails', query, { repoId, nodeId })

    if (!results || results.length === 0) {
      return null
    }

    if (!results[0]) return null
    const node = withoutNulls(results[0])
    const nodeType = node.type === 'abstract_class' ? 'class' : node.type
    const ivmNode: IVMNode = {
      id: node.id,
      type: nodeType,
      position: {
        x: node.x ?? 0,
        y: node.y ?? 0,
        z: node.z ?? 0,
      },
      lod: (node.lod ?? 3) as LODLevel,
      ...(node.parentId && { parentId: node.parentId }),
      metadata: {
        label: node.label,
        path: node.path,
        ...(node.language && { language: node.language }),
        ...(node.loc !== undefined && { loc: node.loc }),
        ...(node.complexity !== undefined && { complexity: node.complexity }),
        ...(node.dependencyCount !== undefined && { dependencyCount: node.dependencyCount }),
        ...(node.dependentCount !== undefined && { dependentCount: node.dependentCount }),
        ...(node.startLine !== undefined &&
          node.endLine !== undefined && {
            location: {
              startLine: node.startLine,
              endLine: node.endLine,
              ...(node.startColumn !== undefined && { startColumn: node.startColumn }),
              ...(node.endColumn !== undefined && { endColumn: node.endColumn }),
            },
          }),
        ...(node.properties && { properties: node.properties }),
      },
    }

    // Cache the result
    await cache.set(cacheKey, ivmNode)

    logger.info('getNodeDetails complete', { repoId, nodeId, durationMs: Date.now() - start })
    return ivmNode
  } catch (err) {
    logger.error('getNodeDetails failed', {
      category: 'neo4j',
      repoId,
      nodeId,
      error: (err as Error).message,
      stack: (err as Error).stack,
    })
    throw err
  }
}

/**
 * Get dependencies for a specific node
 * Returns all nodes that the specified node depends on
 *
 * @param repoId - Repository ID
 * @param nodeId - Node ID
 * @returns Array of dependent nodes
 */
export async function getNodeDependencies(repoId: string, nodeId: string): Promise<IVMNode[]> {
  const start = Date.now()
  logger.debug('getNodeDependencies start', { repoId, nodeId })
  try {
    // Check cache first
    const cacheKey = buildCacheKey('graph', `${repoId}:deps:${nodeId}`)
    const cached = await cache.get<IVMNode[]>(cacheKey)
    if (cached) {
      logger.debug('getNodeDependencies cache hit', {
        repoId,
        nodeId,
        durationMs: Date.now() - start,
      })
      return cached
    }

    // Query dependencies with repository validation
    const query = `
    MATCH (r:Repository {id: $repoId})-[:CONTAINS*]->(source {id: $nodeId})
    MATCH (source)-[e]->(target)
    WHERE type(e) IN ['IMPORTS', 'DEPENDS_ON', 'USES', 'CALLS', 'EXTENDS', 'IMPLEMENTS']
    RETURN DISTINCT target.id as id, target.type as type, target.label as label,
           target.path as path, target.x as x, target.y as y, target.z as z,
           target.lod as lod, target.parentId as parentId,
           target.language as language, target.loc as loc,
           target.complexity as complexity,
           target.dependencyCount as dependencyCount,
           target.dependentCount as dependentCount,
           target.startLine as startLine, target.endLine as endLine,
           target.startColumn as startColumn, target.endColumn as endColumn,
           target.properties as properties
  `
    const results = await tracedRunQuery<Neo4jNode>('getNodeDependencies', query, {
      repoId,
      nodeId,
    })

    const dependencies: IVMNode[] = results.map(withoutNulls).map((node) => {
      const nodeType = node.type === 'abstract_class' ? 'class' : node.type
      return {
        id: node.id,
        type: nodeType,
        position: {
          x: node.x ?? 0,
          y: node.y ?? 0,
          z: node.z ?? 0,
        },
        lod: (node.lod ?? 3) as LODLevel,
        ...(node.parentId && { parentId: node.parentId }),
        metadata: {
          label: node.label,
          path: node.path,
          ...(node.language && { language: node.language }),
          ...(node.loc !== undefined && { loc: node.loc }),
          ...(node.complexity !== undefined && { complexity: node.complexity }),
          ...(node.dependencyCount !== undefined && { dependencyCount: node.dependencyCount }),
          ...(node.dependentCount !== undefined && { dependentCount: node.dependentCount }),
          ...(node.startLine !== undefined &&
            node.endLine !== undefined && {
              location: {
                startLine: node.startLine,
                endLine: node.endLine,
                ...(node.startColumn !== undefined && { startColumn: node.startColumn }),
                ...(node.endColumn !== undefined && { endColumn: node.endColumn }),
              },
            }),
          ...(node.properties && { properties: node.properties }),
        },
      }
    })

    // Cache the result
    await cache.set(cacheKey, dependencies)

    logger.info('getNodeDependencies complete', {
      repoId,
      nodeId,
      count: dependencies.length,
      durationMs: Date.now() - start,
    })
    return dependencies
  } catch (err) {
    logger.error('getNodeDependencies failed', {
      category: 'neo4j',
      repoId,
      nodeId,
      error: (err as Error).message,
      stack: (err as Error).stack,
    })
    throw err
  }
}

/**
 * Calculate statistics for the graph
 */
function calculateGraphStats(nodes: IVMNode[], edges: IVMEdge[]): GraphStats {
  const nodesByType = {} as Record<NodeType, number>
  const edgesByType = {} as Record<EdgeType, number>

  nodes.forEach((node) => {
    const count = nodesByType[node.type] ?? 0
    nodesByType[node.type] = count + 1
  })

  edges.forEach((edge) => {
    const count = edgesByType[edge.type] ?? 0
    edgesByType[edge.type] = count + 1
  })

  // Classes and functions are counted within their file
  const totalLoc = nodes
    .filter((node) => node.type === 'file')
    .reduce((sum, node) => sum + (node.metadata.loc ?? 0), 0)
  const nodesWithComplexity = nodes.filter((n) => n.metadata.complexity !== undefined)
  const avgComplexity =
    nodesWithComplexity.length > 0
      ? nodesWithComplexity.reduce((sum, n) => sum + (n.metadata.complexity ?? 0), 0) /
        nodesWithComplexity.length
      : undefined

  return {
    totalNodes: nodes.length,
    totalEdges: edges.length,
    nodesByType,
    edgesByType,
    ...(totalLoc > 0 && { totalLoc }),
    ...(avgComplexity !== undefined && { avgComplexity }),
  }
}

/**
 * Calculate bounding box for all nodes
 */
function calculateBoundingBox(nodes: IVMNode[]): BoundingBox {
  if (nodes.length === 0) {
    return {
      min: { x: 0, y: 0, z: 0 },
      max: { x: 0, y: 0, z: 0 },
    }
  }

  const positions = nodes.map((n) => n.position)

  return {
    min: {
      x: Math.min(...positions.map((p) => p.x)),
      y: Math.min(...positions.map((p) => p.y)),
      z: Math.min(...positions.map((p) => p.z)),
    },
    max: {
      x: Math.max(...positions.map((p) => p.x)),
      y: Math.max(...positions.map((p) => p.y)),
      z: Math.max(...positions.map((p) => p.z)),
    },
  }
}
