/**
 * Connection search
 *
 * A query with an arrow, like `parser -> logger`, asks for the connections between two ends.
 * A side matches a part of a name or of a path in the repository. There is no fuzzy match: on
 * two sides it gives too many wrong pairs.
 */

import type { EdgeType } from '@diagram-builder/core'
import { getNodeEdges } from '../canvas/edgeIndex'
import type { EdgeIndex } from '../canvas/edgeIndex'
import { compareKeys, nodePath } from '../canvas/layout/engines/layoutKeys'
import type { IVMEdge, IVMGraph, IVMNode } from '../../shared/types'

export interface ConnectionMatch {
  edge: IVMEdge
  source: IVMNode
  target: IVMNode
}

export interface ConnectionSearchResult {
  /** The best matches, at most `MAX_MATCHES` */
  matches: ConnectionMatch[]
  /** All connections that match */
  total: number
}

const MAX_MATCHES = 20
const ARROW = /->|→/
const SEARCHED_TYPES: ReadonlySet<EdgeType> = new Set([
  'calls',
  'imports',
  'depends_on',
  'extends',
  'implements',
])

/** True when the query asks for connections, also before a name is typed */
export function hasArrow(query: string): boolean {
  return ARROW.test(query)
}

/** The two ends of `from -> to`; null without an arrow or without any name */
export function parseConnectionQuery(query: string): { from: string; to: string } | null {
  const arrow = ARROW.exec(query)
  if (!arrow) return null
  const from = query.slice(0, arrow.index).trim()
  const to = query.slice(arrow.index + arrow[0].length).trim()
  return from || to ? { from, to } : null
}

/** How well a node matches a text: exact name, start of the name, anywhere else; null: not at all */
function rankNode(node: IVMNode, text: string, rootPath: string): number | null {
  if (!text) return 0
  const label = node.metadata.label.toLowerCase()
  if (label === text) return 0
  if (label.startsWith(text)) return 1
  const found = label.includes(text) || nodePath(node, rootPath).toLowerCase().includes(text)
  return found ? 2 : null
}

export function searchConnections(
  graph: IVMGraph,
  index: EdgeIndex,
  query: string
): ConnectionSearchResult {
  const ends = parseConnectionQuery(query)
  if (!ends) return { matches: [], total: 0 }
  const from = ends.from.toLowerCase()
  const to = ends.to.toLowerCase()
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]))

  // Start at the end that has a name; each edge is in one of these lists only once
  const forward = from !== ''
  const found: (ConnectionMatch & { rank: number })[] = []
  for (const node of graph.nodes) {
    const rank = rankNode(node, forward ? from : to, graph.metadata.rootPath)
    if (rank === null) continue
    const { outgoing, incoming } = getNodeEdges(index, node.id)
    for (const edge of forward ? outgoing : incoming) {
      if (!SEARCHED_TYPES.has(edge.type)) continue
      const other = nodes.get(forward ? edge.target : edge.source)
      if (!other) continue
      const otherRank = forward ? rankNode(other, to, graph.metadata.rootPath) : 0
      if (otherRank === null) continue
      const [source, target] = forward ? [node, other] : [other, node]
      found.push({ edge, source, target, rank: rank + otherRank })
    }
  }

  found.sort(
    (a, b) =>
      a.rank - b.rank ||
      compareKeys(a.source.metadata.label, b.source.metadata.label) ||
      compareKeys(a.target.metadata.label, b.target.metadata.label)
  )
  return {
    matches: found.slice(0, MAX_MATCHES).map(({ edge, source, target }) => ({
      edge,
      source,
      target,
    })),
    total: found.length,
  }
}
