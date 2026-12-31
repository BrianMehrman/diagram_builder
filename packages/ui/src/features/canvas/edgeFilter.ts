/** Which edges are shown: the rule, without React */

import type { IVMEdge } from '../../shared/types'

export type EdgeKind = 'calls' | 'imports' | 'inheritance'

export interface EdgeFilter {
  /** True: edges of this kind are shown */
  kinds: Record<EdgeKind, boolean>
}

/** The filter that hides nothing */
export const DEFAULT_FILTER: EdgeFilter = {
  kinds: { calls: true, imports: true, inheritance: true },
}

/** The types of edge the city draws */
export const DRAWN_EDGE_TYPES: ReadonlySet<IVMEdge['type']> = new Set([
  'imports',
  'depends_on',
  'calls',
  'extends',
  'implements',
] as const)

const KIND_OF_TYPE: Partial<Record<string, EdgeKind>> = {
  calls: 'calls',
  imports: 'imports',
  depends_on: 'imports',
  extends: 'inheritance',
  implements: 'inheritance',
  inherits: 'inheritance',
}

/** Null for a type that no switch stands for */
export function edgeKind(type: IVMEdge['type']): EdgeKind | null {
  return KIND_OF_TYPE[type] ?? null
}

export function passesEdgeFilter(edge: Pick<IVMEdge, 'type'>, filter: EdgeFilter): boolean {
  const kind = edgeKind(edge.type)
  return kind === null || filter.kinds[kind]
}

function isSameValue(value: unknown, other: unknown): boolean {
  if (typeof value !== 'object' || value === null) return value === other
  return Object.entries(value).every(([key, part]) =>
    isSameValue(part, (other as Record<string, unknown>)[key])
  )
}

export function isDefaultFilter(filter: EdgeFilter): boolean {
  return isSameValue(filter, DEFAULT_FILTER)
}

export type EdgeCounts = Record<EdgeKind, { total: number; passing: number }>

/**
 * How many connections of each kind the codebase has, and how many the filter lets through.
 * Not what is on the screen: distance and selection decide that.
 */
export function edgeCounts(
  graph: { edges: Array<Pick<IVMEdge, 'type' | 'source' | 'target'>> },
  filter: EdgeFilter
): EdgeCounts {
  const counts: EdgeCounts = {
    calls: { total: 0, passing: 0 },
    imports: { total: 0, passing: 0 },
    inheritance: { total: 0, passing: 0 },
  }
  for (const edge of graph.edges) {
    const kind = edgeKind(edge.type)
    if (kind === null || !DRAWN_EDGE_TYPES.has(edge.type) || edge.source === edge.target) continue
    counts[kind].total += 1
    if (passesEdgeFilter(edge, filter)) counts[kind].passing += 1
  }
  return counts
}
