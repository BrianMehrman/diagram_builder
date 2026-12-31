/** Which edges are shown: the rule, without React */

import { nodePath } from './layout/engines/layoutKeys'
import type { IVMEdge, IVMGraph } from '../../shared/types'

export type EdgeKind = 'calls' | 'imports' | 'inheritance'

/** Of the focused node: what it uses, what uses it, or both */
export type EdgeDirection = 'both' | 'out' | 'in'

export const DIRECTION_LABELS: Record<EdgeDirection, string> = {
  both: 'Both',
  out: 'Uses',
  in: 'Used by',
}

export interface EdgeFilter {
  /** True: edges of this kind are shown */
  kinds: Record<EdgeKind, boolean>
  /** Only edges with an end whose path contains this text; '' for everywhere */
  path: string
  /** True: no edge with an end in a test file */
  hideTests: boolean
  direction: EdgeDirection
  /** True: no call that was only guessed from the name */
  hideUncertain: boolean
}

/** What the rule needs to know about the graph, beside the edge itself */
export interface FilterContext {
  /** Path below the root of the repository, by node id */
  paths: ReadonlyMap<string, string>
  /** The node the direction is read from */
  focusNodeId?: string | null
  /** "<source>-><target>" with a certain call; not there while the calls are not known */
  certainCalls?: ReadonlySet<string> | undefined
}

/** The filter that hides nothing */
export const DEFAULT_FILTER: EdgeFilter = {
  kinds: { calls: true, imports: true, inheritance: true },
  path: '',
  hideTests: false,
  direction: 'both',
  hideUncertain: false,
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

const TEST_PATHS = [
  /\.(test|spec)\.[^./]+$/,
  /(^|\/)(__tests__|test|tests)\//,
  /(^|\/)test_[^/]*\.py$/,
  /_test\.(py|go)$/,
]

/** For a path below the root of the repository: the folders above it say nothing */
export function isTestPath(path: string): boolean {
  return TEST_PATHS.some((pattern) => pattern.test(path))
}

type FilterGraph = Pick<IVMGraph, 'nodes' | 'metadata'>

const contexts = new WeakMap<FilterGraph, FilterContext>()

/** The context of a graph, built once per graph object */
export function filterContext(graph: FilterGraph | undefined): FilterContext {
  if (!graph) return { paths: new Map() }
  let context = contexts.get(graph)
  if (!context) {
    const { rootPath } = graph.metadata
    context = { paths: new Map(graph.nodes.map((node) => [node.id, nodePath(node, rootPath)])) }
    contexts.set(graph, context)
  }
  return context
}

/** True for an edge of the focused node that runs the other way; other edges never do */
function isAgainstDirection(
  { source, target }: Pick<IVMEdge, 'source' | 'target'>,
  direction: EdgeDirection,
  focusNodeId: string | null | undefined
): boolean {
  if (direction === 'both' || (source !== focusNodeId && target !== focusNodeId)) return false
  return (direction === 'out' ? source : target) !== focusNodeId
}

/** True when every part of the filter lets the edge through */
export function passesEdgeFilter(
  edge: Pick<IVMEdge, 'type' | 'source' | 'target'>,
  filter: EdgeFilter,
  { paths, focusNodeId, certainCalls }: FilterContext
): boolean {
  if (isAgainstDirection(edge, filter.direction, focusNodeId)) return false
  const kind = edgeKind(edge.type)
  if (kind !== null && !filter.kinds[kind]) return false
  if (kind === 'calls' && filter.hideUncertain && certainCalls) {
    if (!certainCalls.has(`${edge.source}->${edge.target}`)) return false
  }
  const source = paths.get(edge.source) ?? ''
  const target = paths.get(edge.target) ?? ''
  if (filter.hideTests && (isTestPath(source) || isTestPath(target))) return false
  const text = filter.path.trim().toLowerCase()
  return !text || source.toLowerCase().includes(text) || target.toLowerCase().includes(text)
}

function isSameValue(value: unknown, other: unknown): boolean {
  if (typeof value !== 'object' || value === null) return value === other
  return Object.entries(value).every(([key, part]) =>
    isSameValue(part, (other as Record<string, unknown>)[key])
  )
}

export function isDefaultFilter(filter: EdgeFilter): boolean {
  return isSameValue({ ...filter, path: filter.path.trim() }, DEFAULT_FILTER)
}

export type EdgeCounts = Record<EdgeKind, { total: number; passing: number }>

/** So few calls can all be read, and drawn fast enough, from above the city */
export const FAR_CALL_LIMIT = 100

/**
 * True when a path leaves few enough calls to draw them at any distance. `farCalls` are those
 * that pass and that the city draws with nothing selected.
 */
export function isNarrowFilter({ path }: EdgeFilter, farCalls: number): boolean {
  return path.trim() !== '' && farCalls <= FAR_CALL_LIMIT
}

/** Whether an edge of the graph is a connection the city can draw */
export function isCounted({ type, source, target }: Pick<IVMEdge, 'type' | 'source' | 'target'>) {
  return DRAWN_EDGE_TYPES.has(type) && source !== target
}

/**
 * How many connections of each kind the codebase has, and how many the filter lets through.
 * Not what is on the screen: distance and selection decide that.
 */
export function edgeCounts(
  graph: { edges: Array<Pick<IVMEdge, 'type' | 'source' | 'target'>> },
  filter: EdgeFilter,
  context: FilterContext
): EdgeCounts {
  const counts: EdgeCounts = {
    calls: { total: 0, passing: 0 },
    imports: { total: 0, passing: 0 },
    inheritance: { total: 0, passing: 0 },
  }
  for (const edge of graph.edges) {
    const kind = edgeKind(edge.type)
    if (kind === null || !isCounted(edge)) continue
    counts[kind].total += 1
    if (passesEdgeFilter(edge, filter, context)) counts[kind].passing += 1
  }
  return counts
}
