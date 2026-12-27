import { SemanticTier } from '@diagram-builder/core'
import type { GroupNode, ParseResult } from '@diagram-builder/core'

/**
 * The folders and modules of a repository. External libraries have the same tier, but are no
 * part of the city.
 */
export function getModuleGroups({ graph, hierarchy }: ParseResult): GroupNode[] {
  const libraries = new Set(
    graph.nodes.filter((n) => n.metadata.properties?.isExternal === true).map((n) => n.id)
  )
  const collect = (group: GroupNode): GroupNode[] =>
    group.tier === SemanticTier.Module ? [group] : group.children.flatMap(collect)
  return collect(hierarchy.root).filter(({ id }) => !libraries.has(id))
}
