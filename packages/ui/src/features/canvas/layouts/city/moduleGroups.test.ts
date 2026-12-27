import { SemanticTier } from '@diagram-builder/core'
import type { GroupNode, ParseResult } from '@diagram-builder/core'
import { expect, it } from 'vitest'
import { createRepoGraph } from '../../layout/testing/repoGraph'
import { getModuleGroups } from './moduleGroups'

it('gives the folders, and not the external libraries, which have the same tier', () => {
  const group = (id: string, tier: SemanticTier, children: GroupNode[] = []): GroupNode => ({
    id,
    label: id,
    tier,
    nodeIds: [id],
    children,
  })
  const graph = createRepoGraph({ files: {} })
  graph.nodes.push({
    id: 'external:react',
    type: 'module',
    lod: SemanticTier.Module,
    position: { x: 0, y: 0, z: 0 },
    metadata: { label: 'react', path: 'react', properties: { isExternal: true } },
  })
  const root = group('root', SemanticTier.Repository, [
    group('src', SemanticTier.Module, [group('src/a.ts', SemanticTier.File)]),
    group('external:react', SemanticTier.Module),
  ])
  const result = { graph, hierarchy: { root } } as unknown as ParseResult
  expect(getModuleGroups(result).map(({ id }) => id)).toEqual(['src'])
})
