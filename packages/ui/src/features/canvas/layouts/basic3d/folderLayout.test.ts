import { describe, expect, it } from 'vitest'
import type { IVMEdge, IVMGraph, IVMNode } from '@diagram-builder/core'
import { buildClusters } from './clusterBuilder'
import { buildFolderLayout, MIN_CLUSTER_RADIUS } from './folderLayout'

const OPTIONS = { depthSpacing: 5, rootRadius: 2 }

/** Folders of different sizes whose files import each other across the folders */
function makeGraph(sizes: number[]): IVMGraph {
  const nodes = sizes.flatMap((size, folder) =>
    Array.from(
      { length: size },
      (_, i): IVMNode => ({
        id: `f${folder}-${i}`,
        type: 'file',
        position: { x: 0, y: 0, z: 0 },
        lod: 3,
        metadata: { label: `n${i}`, path: `/src/folder${folder}/n${i}.ts` },
      })
    )
  )
  const edges = nodes.flatMap((node, i): IVMEdge[] => {
    const target = nodes[(i * 7 + 3) % nodes.length]!
    return [
      { id: `e${i}`, source: node.id, target: target.id, type: 'imports', lod: 3, metadata: {} },
    ]
  })
  return { nodes, edges } as unknown as IVMGraph
}

const graph = makeGraph([107, 64, 57, 46, 31, 20, 12, 8, 5, 3, 1, 1, 1])

describe('buildFolderLayout', () => {
  it('keeps the spheres of all folders apart', () => {
    const { positions } = buildFolderLayout(graph, OPTIONS)
    const spheres = [...buildClusters(graph, positions).values()].map((cluster) => ({
      ...cluster.centroid,
      radius: Math.max(cluster.radius, MIN_CLUSTER_RADIUS),
    }))
    expect(spheres).toHaveLength(13)
    spheres.forEach((a, i) =>
      spheres.slice(i + 1).forEach((b) => {
        // Also seen from above: the distance over the ground alone is enough
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(a.radius + b.radius)
      })
    )
  })

  it('stands every sphere on the ground', () => {
    const { positions, bounds } = buildFolderLayout(graph, OPTIONS)
    for (const { centroid, radius } of buildClusters(graph, positions).values()) {
      expect(centroid.y).toBeCloseTo(Math.max(radius, MIN_CLUSTER_RADIUS))
    }
    expect(bounds.min.y).toBeGreaterThanOrEqual(-1e-6)
  })

  it('gives every node a place of its own, the same every time', () => {
    const { positions } = buildFolderLayout(graph, OPTIONS)
    expect(positions.size).toBe(graph.nodes.length)
    const places = [...positions.values()].map(({ x, y, z }) =>
      [x, y, z].map((value) => value.toFixed(3)).join()
    )
    expect(new Set(places).size).toBe(places.length)
    expect(buildFolderLayout(graph, OPTIONS).positions).toEqual(positions)
  })

  it('has no places for an empty graph', () => {
    const { positions, bounds } = buildFolderLayout(makeGraph([]), OPTIONS)
    expect(positions.size).toBe(0)
    expect(bounds.min).toEqual({ x: 0, y: 0, z: 0 })
  })
})
