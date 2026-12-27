/**
 * The same repository always gives the same city (story 13-6)
 */

import { describe, expect, it } from 'vitest'
import { flattenHierarchicalLayout } from '../hierarchicalUtils'
import { createRepoGraph, type RepoGraphOptions } from '../testing/repoGraph'
import { relativeId } from './layoutKeys'
import { RadialCityLayoutEngine } from './radialCityLayout'
import type { IVMGraph } from '../../../../shared/types'

const FOLDERS = ['src/api', 'src/web', 'src/Core', 'src/api/routes', 'lib', 'docs/élan']
const paths = FOLDERS.flatMap((folder) =>
  Array.from({ length: 8 }, (_, i) => `${folder}/file${i}.ts`)
)
const repository: RepoGraphOptions = {
  files: {
    'index.ts': 1,
    'config.ts': 0,
    ...Object.fromEntries(paths.map((path, i) => [path, i % 5])),
  },
  // Inside a folder and between folders
  imports: paths.flatMap(
    (path, i): Array<[string, string]> => [
      [path, paths[(i + 3) % paths.length] ?? path],
      [path, paths[(i + 11) % paths.length] ?? path],
    ]
  ),
}

/** Everything the city is drawn from, without the import folder in the names */
function cityOf(graph: IVMGraph) {
  const layout = new RadialCityLayoutEngine().layout(graph)
  const root = graph.metadata.rootPath
  return {
    positions: Object.fromEntries(
      [...flattenHierarchicalLayout(layout)].map(([id, at]) => [relativeId(id, root), at])
    ),
    districts: layout.districts.map(({ id, arc, blocks }) => ({ id, arc, plots: blocks.length })),
  }
}

/** Another order, the same one every time */
const shuffled = <T>(items: T[]): T[] =>
  items
    .map((item, i) => ({ item, order: (i * 7919) % 1009 }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item)

describe('RadialCityLayoutEngine: same repository, same city', () => {
  const graph = createRepoGraph(repository)
  const city = cityOf(graph)

  it('lays out every folder and node', () => {
    expect(city.districts.map(({ id }) => id).sort()).toEqual(['.', ...FOLDERS].sort())
    for (const { id } of graph.nodes) {
      expect(city.positions).toHaveProperty([relativeId(id, '/repo')])
    }
  })

  it('gives the same city twice', () => {
    expect(cityOf(createRepoGraph(repository))).toEqual(city)
  })

  it('gives the same city for shuffled nodes and edges', () => {
    const other = { ...graph, nodes: shuffled(graph.nodes), edges: shuffled(graph.edges) }
    expect(other.nodes).not.toEqual(graph.nodes)
    expect(cityOf(other)).toEqual(city)
  })

  it('gives the same city for the same repository in another folder', () => {
    expect(cityOf(createRepoGraph({ ...repository, rootPath: '/tmp/clones/7f3a' }))).toEqual(city)
  })

  it('keeps the ring of each folder when a file is added to the top folder', () => {
    const withoutTop = Object.fromEntries(paths.map((path) => [path, 1]))
    const rings = (files: Record<string, number>) =>
      Object.fromEntries(
        cityOf(createRepoGraph({ files })).districts.map(({ id, arc }) => [id, arc.ringDepth])
      )
    expect(rings({ ...withoutTop, 'new.ts': 0 })).toEqual({ '.': 0, ...rings(withoutTop) })
  })

  it('lays out a graph without a root path', () => {
    // The API sends null for the sample repositories
    const metadata = { ...graph.metadata, rootPath: null as unknown as string }
    const positions = flattenHierarchicalLayout(
      new RadialCityLayoutEngine().layout({ ...graph, metadata })
    )
    for (const { id } of graph.nodes) expect(positions.has(id)).toBe(true)
  })
})
