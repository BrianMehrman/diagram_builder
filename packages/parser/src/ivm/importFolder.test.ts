/** What the city needs from a real import, whatever folder the repository is in */
import { cp, mkdtemp, realpath, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { IVMGraph } from '../../../core/src/ivm/types.js'
import { runParserPipeline } from '../index'

const REPOSITORY = path.resolve(__dirname, '../../../../tests/fixtures/repositories/medium-ts-repo')

describe('a repository imported from two folders', () => {
  let folder: string
  const graphs: { root: string; graph: IVMGraph }[] = []

  beforeAll(async () => {
    folder = await realpath(await mkdtemp(path.join(os.tmpdir(), 'two-folders-')))
    for (const name of ['first', 'another-place/second']) {
      const root = path.join(folder, name)
      await cp(REPOSITORY, root, { recursive: true })
      graphs.push({ root, graph: await runParserPipeline({ path: root }, { name: 'same' }) })
    }
  }, 60_000)
  afterAll(() => rm(folder, { recursive: true, force: true }))

  it('gives the same nodes and edges in the same order', () => {
    const [first, second] = graphs.map(({ root, graph }) =>
      JSON.parse(JSON.stringify({ nodes: graph.nodes, edges: graph.edges }).replaceAll(root, ''))
    )
    expect(first.nodes.length).toBeGreaterThan(20)
    expect(second).toEqual(first)
  })

  it('says for every class and function which file it is in', () => {
    const { graph } = graphs[0]!
    const inside = graph.nodes.filter(({ type }) => type === 'class' || type === 'function')
    expect(inside.length).toBeGreaterThan(5)
    for (const { parentId, metadata } of inside) expect(parentId).toBe(`file:${metadata.path}`)
  })
})
