/**
 * folderLayout.ts
 *
 * Places the nodes of each folder together, in a ball of its own, and the balls side by side on
 * the ground. The far view draws one sphere around each folder: when the whole graph was one
 * tree, the files of a folder were spread all over it, and all spheres lay inside each other.
 * Inside a ball the nodes keep the tree of their dependencies, entry points in the middle.
 */

import type { IVMGraph, IVMNode, Position3D } from '@diagram-builder/core'
import { groupNodes } from './clusterBuilder'
import { buildRadialTree, type RadialTreeOptions, type RadialTreeResult } from './radialTree'

/** The smallest sphere that is drawn around a folder; the layout keeps room for it */
export const MIN_CLUSTER_RADIUS = 5

/** Free space between two spheres */
const GAP = 4

/** The middle shell grows with the number of nodes on it, so they do not touch */
const ROOT_SPREAD = 0.9

interface Ball {
  key: string
  positions: Map<string, Position3D>
  /** What `buildClusters` finds again as the centroid */
  middle: Position3D
  radius: number
  maxDepth: number
}

function buildBall(
  key: string,
  nodes: IVMNode[],
  graph: IVMGraph,
  options: RadialTreeOptions
): Ball {
  const ids = new Set(nodes.map(({ id }) => id))
  const edges = graph.edges.filter(({ source, target }) => ids.has(source) && ids.has(target))
  const { positions, maxDepth } = buildRadialTree(
    { ...graph, nodes, edges },
    {
      depthSpacing: options.depthSpacing,
      rootRadius: Math.max(options.rootRadius, ROOT_SPREAD * Math.sqrt(nodes.length)),
    }
  )
  const middle = { x: 0, y: 0, z: 0 }
  for (const { x, y, z } of positions.values()) {
    middle.x += x / positions.size
    middle.y += y / positions.size
    middle.z += z / positions.size
  }
  let radius = MIN_CLUSTER_RADIUS
  for (const { x, y, z } of positions.values()) {
    radius = Math.max(radius, Math.hypot(x - middle.x, y - middle.y, z - middle.z))
  }
  return { key, positions, middle, radius, maxDepth }
}

interface Circle {
  x: number
  z: number
  radius: number
}

/** The free place nearest to the middle, looking outwards in rings */
function findPlace(radius: number, placed: readonly Circle[]): Circle {
  const step = MIN_CLUSTER_RADIUS
  for (let ring = 0; ; ring += step) {
    const count = Math.max(1, Math.ceil((2 * Math.PI * ring) / step))
    for (let i = 0; i < count; i++) {
      const angle = (2 * Math.PI * i) / count
      const x = ring * Math.cos(angle)
      const z = ring * Math.sin(angle)
      const isFree = placed.every(
        (other) => Math.hypot(x - other.x, z - other.z) >= radius + other.radius + GAP
      )
      if (isFree) return { x, z, radius }
    }
  }
}

export function buildFolderLayout(graph: IVMGraph, options: RadialTreeOptions): RadialTreeResult {
  const balls = [...groupNodes(graph.nodes)]
    .map(([key, nodes]) => buildBall(key, nodes, graph, options))
    // The large ones first, in the middle; by name after that, so the result is always the same
    .sort((a, b) => b.radius - a.radius || (a.key < b.key ? -1 : 1))

  const positions = new Map<string, Position3D>()
  const min = { x: Infinity, y: Infinity, z: Infinity }
  const max = { x: -Infinity, y: -Infinity, z: -Infinity }
  const placed: Circle[] = []
  let maxDepth = 0

  for (const { positions: local, middle, radius, maxDepth: depth } of balls) {
    const place = findPlace(radius, placed)
    placed.push(place)
    maxDepth = Math.max(maxDepth, depth)
    for (const [id, { x, y, z }] of local) {
      const position = {
        x: place.x + x - middle.x,
        // The ball stands on the ground
        y: radius + y - middle.y,
        z: place.z + z - middle.z,
      }
      positions.set(id, position)
      for (const axis of ['x', 'y', 'z'] as const) {
        min[axis] = Math.min(min[axis], position[axis])
        max[axis] = Math.max(max[axis], position[axis])
      }
    }
  }

  if (positions.size === 0) {
    const origin = { x: 0, y: 0, z: 0 }
    return { positions, bounds: { min: origin, max: { ...origin } }, maxDepth }
  }
  return { positions, bounds: { min, max }, maxDepth }
}
