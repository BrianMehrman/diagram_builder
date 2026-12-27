/**
 * Generated repositories for layout tests.
 *
 * Shaped like a real import: absolute paths, and ids made from them. Functions have no
 * `parentId`, as in imports made before story 13-17.
 */

import { calculateBounds, calculateStats, SemanticTier } from '@diagram-builder/core'
import type { IVMEdge, IVMGraph, IVMNode } from '../../../../shared/types'

export interface RepoGraphOptions {
  /** Default '/repo' */
  rootPath?: string
  /** Relative path of each file, with its number of functions */
  files: Record<string, number>
  /** Pairs of relative paths: the first file imports the second */
  imports?: Array<[string, string]>
}

export function createRepoGraph({
  rootPath = '/repo',
  files,
  imports = [],
}: RepoGraphOptions): IVMGraph {
  const node = (id: string, type: IVMNode['type'], label: string, path: string): IVMNode => ({
    id,
    type,
    lod: SemanticTier.Symbol,
    position: { x: 0, y: 0, z: 0 },
    metadata: { label, path },
  })

  const nodes = Object.entries(files).flatMap(([relative, functionCount]) => {
    const path = `${rootPath}/${relative}`
    return [
      node(`file:${path}`, 'file', relative.split('/').pop() ?? relative, path),
      ...Array.from({ length: functionCount }, (_, i) =>
        node(`function:${path}:fn${i}`, 'function', `fn${i}`, path)
      ),
    ]
  })
  const edges = imports.map(([from, to]): IVMEdge => {
    const source = `file:${rootPath}/${from}`
    const target = `file:${rootPath}/${to}`
    return {
      id: `${source}--imports--${target}`,
      source,
      target,
      type: 'imports',
      lod: SemanticTier.Symbol,
      metadata: {},
    }
  })

  return {
    nodes,
    edges,
    metadata: {
      name: 'generated',
      schemaVersion: '1.0.0',
      generatedAt: '2026-01-01T00:00:00.000Z',
      rootPath,
      languages: ['typescript'],
      stats: calculateStats(nodes, edges),
    },
    bounds: calculateBounds(nodes),
  }
}
