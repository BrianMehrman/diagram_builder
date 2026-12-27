/**
 * Graph Storage
 *
 * Writes parsed graphs to Neo4j and removes them again.
 */

import { runQuery } from '../database/query-utils'
import type { IVMGraph } from '@diagram-builder/core'

export interface StorageProgress {
  percentage: number
  message: string
}

/** Neo4j label for an IVM node type, e.g. `class` -> `Class` */
function toLabel(type: string): string {
  return type.charAt(0).toUpperCase() + type.slice(1)
}

type OnProgress = (progress: StorageProgress) => Promise<void>

const PROGRESS_INTERVAL = 20

/**
 * Store a graph under a repository.
 *
 * Node ids are derived from file paths, so two imports of the same source produce
 * the same ids. Nodes are therefore keyed by (repositoryId, id), never by id alone.
 */
export async function storeGraph(
  repositoryId: string,
  ivm: IVMGraph,
  onProgress: OnProgress = async () => {}
): Promise<void> {
  const totalNodes = ivm.nodes.length
  const totalEdges = ivm.edges.length

  await onProgress({ percentage: 85, message: `Storing ${totalNodes} nodes...` })

  for (const [i, node] of ivm.nodes.entries()) {
    const { metadata } = node
    const properties = metadata.properties ?? {}
    await runQuery(
      `
      MATCH (r:Repository {id: $repoId})
      MERGE (n:${toLabel(node.type)} {repositoryId: $repoId, id: $id})
      SET n.label = $label,
          n.path = $path,
          n.type = $type,
          n.x = $x,
          n.y = $y,
          n.z = $z,
          n.lod = $lod,
          n.parentId = $parentId,
          n.language = $language,
          n.loc = $loc,
          n.complexity = $complexity,
          n.startLine = $startLine,
          n.endLine = $endLine,
          n.visibility = $visibility,
          n.isAbstract = $isAbstract,
          n.methodCount = $methodCount,
          n.isExported = $isExported,
          n.isDeprecated = $isDeprecated,
          n.changeCount = $changeCount,
          n.testCoverage = $testCoverage,
          n.isExternal = $isExternal,
          n.infrastructureType = $infrastructureType,
          n.packageVersion = $packageVersion,
          n.isBuiltin = $isBuiltin,
          n.metadata = $metadata
      MERGE (r)-[:CONTAINS]->(n)
      `,
      {
        repoId: repositoryId,
        id: node.id,
        label: metadata.label,
        path: metadata.path,
        type: node.type,
        x: node.position.x,
        y: node.position.y,
        z: node.position.z,
        lod: node.lod,
        parentId: node.parentId || null,
        language: metadata.language || null,
        loc: metadata.loc ?? null,
        complexity: metadata.complexity ?? null,
        startLine: metadata.location?.startLine ?? null,
        endLine: metadata.location?.endLine ?? null,
        visibility: properties['visibility'] ?? null,
        isAbstract: properties['isAbstract'] ?? null,
        methodCount: properties['methodCount'] ?? null,
        isExported: properties['isExported'] ?? null,
        isDeprecated: properties['isDeprecated'] ?? null,
        changeCount: properties['changeCount'] ?? null,
        testCoverage: properties['testCoverage'] ?? null,
        isExternal: properties['isExternal'] ?? null,
        infrastructureType: properties['infrastructureType'] ?? null,
        packageVersion: properties['packageVersion'] ?? null,
        isBuiltin: properties['isBuiltin'] ?? null,
        metadata: JSON.stringify(metadata),
      }
    )

    if ((i + 1) % PROGRESS_INTERVAL === 0 || i === totalNodes - 1) {
      await onProgress({
        percentage: 85 + Math.round(((i + 1) / totalNodes) * 7),
        message: `Storing nodes (${i + 1}/${totalNodes})`,
      })
    }
  }

  const labelById = new Map(ivm.nodes.map((node) => [node.id, toLabel(node.type)]))

  await onProgress({ percentage: 92, message: `Storing ${totalEdges} edges...` })

  for (const [i, edge] of ivm.edges.entries()) {
    const edgeType = edge.type.toUpperCase().replace(/-/g, '_')
    const sourceLabel = labelById.get(edge.source)
    const targetLabel = labelById.get(edge.target)
    if (!sourceLabel || !targetLabel) continue

    await runQuery(
      `
      MATCH (source:${sourceLabel} {repositoryId: $repoId, id: $sourceId})
      MATCH (target:${targetLabel} {repositoryId: $repoId, id: $targetId})
      MERGE (source)-[rel:${edgeType} {id: $id}]->(target)
      SET rel.label = $label,
          rel.lod = $lod,
          rel.metadata = $metadata
      `,
      {
        repoId: repositoryId,
        id: edge.id,
        sourceId: edge.source,
        targetId: edge.target,
        label: edge.metadata.label || null,
        lod: edge.lod ?? null,
        metadata: JSON.stringify(edge.metadata || {}),
      }
    )

    if ((i + 1) % PROGRESS_INTERVAL === 0 || i === totalEdges - 1) {
      await onProgress({
        percentage: 92 + Math.round(((i + 1) / totalEdges) * 6),
        message: `Storing edges (${i + 1}/${totalEdges})`,
      })
    }
  }
}

/**
 * Delete a repository and its nodes.
 *
 * Imports made before nodes were keyed by repository can still share nodes,
 * so anything another repository contains is left in place.
 */
export async function deleteRepositoryGraph(repositoryId: string): Promise<void> {
  await runQuery(
    `
    MATCH (r:Repository {id: $repositoryId})
    OPTIONAL MATCH (r)-[:CONTAINS]->(n)
    WHERE NOT EXISTS {
      MATCH (other:Repository)-[:CONTAINS]->(n)
      WHERE other <> r
    }
    DETACH DELETE n, r
    `,
    { repositoryId }
  )
}
