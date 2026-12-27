/**
 * Indicator Availability
 *
 * Tells which city indicators the loaded graph has data for, so the controls for the
 * others can be disabled and say why.
 */

import { useMemo } from 'react'
import { useCanvasStore } from '../../store'
import type { IVMGraph } from '../../../../shared/types'

export type IndicatorKey = 'cranes' | 'lighting' | 'smog' | 'deprecated' | 'churnHeight'

export type IndicatorAvailability = Record<IndicatorKey, boolean>

/** Why an indicator cannot be shown, and what to do about it */
export const UNAVAILABLE_REASON: Record<IndicatorKey, string> = {
  cranes:
    'No change history in this import. Import a Git repository, or a folder inside one, with at least two commits in the last year.',
  churnHeight:
    'No change history in this import. Import a Git repository, or a folder inside one, with at least two commits in the last year.',
  lighting:
    'No test coverage report found. Add an lcov report (for example coverage/lcov.info) and import again.',
  smog: 'No complexity data in this import.',
  deprecated: 'This import has no deprecation data. Import the codebase again to read it.',
}

const NONE: IndicatorAvailability = {
  cranes: false,
  lighting: false,
  smog: false,
  deprecated: false,
  churnHeight: false,
}

/** Checks the nodes once; a node counts when the value is present, including 0 and false */
export function getIndicatorAvailability(
  graph: IVMGraph | null | undefined
): IndicatorAvailability {
  if (!graph) return NONE
  const result = { ...NONE }
  for (const node of graph.nodes) {
    const props = node.metadata?.properties
    if (typeof props?.changeCount === 'number') {
      result.cranes = true
      result.churnHeight = true
    }
    if (typeof props?.testCoverage === 'number') result.lighting = true
    if (typeof props?.isDeprecated === 'boolean') result.deprecated = true
    if (typeof node.metadata?.complexity === 'number') result.smog = true
  }
  return result
}

export function useIndicatorAvailability(): IndicatorAvailability {
  const graph = useCanvasStore((s) => s.parseResult?.graph)
  return useMemo(() => getIndicatorAvailability(graph), [graph])
}
