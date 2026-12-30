/**
 * A world for the call highlight: the full graph has the methods and the raw calls between them,
 * the Symbol tier (what the city draws) has the calls aggregated to pairs of classes, with ids
 * like `Trio--calls-->Single`. The two never share an edge id.
 */

import { SemanticTier } from '@diagram-builder/core'
import type { ParseResult } from '@diagram-builder/core'
import { createGraph } from './conformanceFixtures'
import { interiorNodes, toRealisticParseResult } from '../interior/interiorFixtures'
import type { IVMEdge, IVMGraph } from '../../../shared/types'

function link(source: string, target: string, aggregated: boolean): IVMEdge {
  return {
    id: aggregated ? `${source}--calls-->${target}` : `${source}--calls--${target}`,
    source,
    target,
    type: 'calls',
    lod: aggregated ? SemanticTier.Symbol : SemanticTier.Detail,
    metadata: {},
  }
}

/** Trio.open calls Single.only; Trio.hidden calls Remote.faraway; Single calls Remote */
export const rawCalls = [
  link('Trio.open', 'Single.only', false),
  link('Trio.hidden', 'Remote.faraway', false),
  link('Single.only', 'Remote.distant', false),
]
export const drawnCalls = [
  link('Trio', 'Single', true),
  link('Trio', 'Remote', true),
  link('Single', 'Remote', true),
]

export const fullGraph: IVMGraph = createGraph(interiorNodes, rawCalls)

/** The graph the city is laid out from: no methods, aggregated calls */
export const symbolGraph: IVMGraph = createGraph(
  interiorNodes.filter(({ lod }) => lod < SemanticTier.Detail),
  drawnCalls
)

export function toCallParseResult(): ParseResult {
  const base = toRealisticParseResult(fullGraph)
  const tiers = { ...base.tiers }
  for (const tier of [
    SemanticTier.Repository,
    SemanticTier.Package,
    SemanticTier.Module,
    SemanticTier.File,
    SemanticTier.Symbol,
  ]) {
    tiers[tier] = symbolGraph
  }
  return { ...base, tiers }
}
