/**
 * A codebase of calls from one folder to another, one per pair of functions. `inside` adds that
 * many calls between functions of the first folder; `count` functions make `count * (count - 1)`.
 */

import { createGraph } from './conformanceFixtures'
import type { IVMEdge, IVMGraph, IVMNode } from '../../../shared/types'

const node = (id: string, type: IVMNode['type'], path: string, parentId?: string): IVMNode => ({
  id,
  type,
  lod: type === 'file' ? 3 : 4,
  position: { x: 0, y: 0, z: 0 },
  ...(parentId !== undefined && { parentId }),
  metadata: { label: id, path, properties: {} },
})

export function crossFolderCalls(count: number, inside = 0): IVMGraph {
  const indices = Array.from({ length: count }, (_, i) => i)
  const nodes = ['a', 'b'].flatMap((folder) => {
    const path = `src/${folder}/code.ts`
    return [
      node(folder, 'file', path),
      ...indices.map((i) => node(`${folder}${i}`, 'function', path, folder)),
    ]
  })
  const call = (source: string, target: string): IVMEdge => ({
    id: `${source}--calls-->${target}`,
    source,
    target,
    type: 'calls',
    lod: 4,
    metadata: {},
  })
  const within = indices.flatMap((i) =>
    indices.filter((j) => j !== i).map((j) => call(`a${i}`, `a${j}`))
  )
  return createGraph(nodes, [
    ...indices.map((i) => call(`a${i}`, `b${i}`)),
    ...within.slice(0, inside),
  ])
}
