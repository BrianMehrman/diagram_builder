/**
 * Which drawn calls are really in the code
 *
 * The drawn edges are aggregated and do not say how their calls were found; the calls of the full
 * graph do. A call without the flag counts as certain.
 */

import { resolveFocusNodeId } from './hooks/useFocusNodeId'
import type { IVMGraph } from '../../shared/types'

const cache = new WeakMap<IVMGraph, ReadonlySet<string>>()

/**
 * "<source>-><target>" of the Symbol-tier nodes with at least one certain call between them,
 * built once per graph
 */
export function certainCallPairs(fullGraph: IVMGraph): ReadonlySet<string> {
  const cached = cache.get(fullGraph)
  if (cached) return cached
  const pairs = new Set<string>()
  for (const { type, source, target, metadata } of fullGraph.edges) {
    if (type !== 'calls' || metadata.properties?.uncertain === true) continue
    pairs.add(`${resolveFocusNodeId(source, fullGraph)}->${resolveFocusNodeId(target, fullGraph)}`)
  }
  cache.set(fullGraph, pairs)
  return pairs
}
