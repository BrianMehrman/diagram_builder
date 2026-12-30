/** A building must show which file it belongs to (story 13-17) */
import { describe, expect, it } from 'vitest'
import { createRepoGraph } from '../testing/repoGraph'
import { RadialCityLayoutEngine } from './radialCityLayout'

// More than 3 files: smaller folders share one plot
const names = ['alpha', 'beta', 'gamma', 'delta', 'epsilon']
const bare = createRepoGraph({
  files: { 'src/index.ts': 1, ...Object.fromEntries(names.map((n) => [`src/area/${n}.ts`, 2])) },
})
// As the parser gives it: everything in a file has the file as its parent
const graph = {
  ...bare,
  nodes: bare.nodes.map((node) =>
    node.type === 'file' ? node : { ...node, parentId: `file:${node.metadata.path}` }
  ),
}

describe.each([1, 0.2])('at density %s', (density) => {
  const { positions } = new RadialCityLayoutEngine().layout(graph, { density })
  const files = graph.nodes.filter(({ type }) => type === 'file').map(({ id }) => id)
  const apart = (a: string, b: string) => {
    const [p, q] = [positions.get(a)!, positions.get(b)!]
    return Math.max(Math.abs(p.x - q.x), Math.abs(p.z - q.z))
  }

  it('puts each building nearest to its own file', () => {
    const buildings = graph.nodes.filter(({ type }) => type === 'function')
    expect(buildings).toHaveLength(11)
    for (const { id, parentId } of buildings) {
      const nearest = [...files].sort((a, b) => apart(id, a) - apart(id, b))[0]
      expect(nearest).toBe(parentId)
    }
  })

  it('keeps the plots of all files apart', () => {
    for (const [i, a] of files.entries())
      for (const b of files.slice(i + 1)) expect(apart(a, b)).toBeGreaterThanOrEqual(5)
  })
})
