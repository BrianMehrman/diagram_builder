/** Which edges are shown: the rule, without React */

import type { IVMEdge } from '../../shared/types'

export type EdgeKind = 'calls' | 'imports' | 'inheritance'

export interface EdgeFilter {
  /** True: edges of this kind are shown */
  kinds: Record<EdgeKind, boolean>
}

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
