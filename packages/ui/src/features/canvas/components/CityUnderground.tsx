/**
 * CityUnderground Sub-Orchestrator (Stories 11-9, 11-10)
 *
 * Renders structural edges as underground pipe geometry.
 */

import { UndergroundPipes } from './UndergroundPipes'
import { useUndergroundEdges } from '../layouts/city/useUndergroundEdges'
import type { IVMGraph } from '../../../shared/types'

interface CityUndergroundProps {
  graph: IVMGraph
}

export function CityUnderground({ graph }: CityUndergroundProps) {
  const pipes = useUndergroundEdges(graph)
  return pipes.length > 0 ? <UndergroundPipes pipes={pipes} /> : null
}
