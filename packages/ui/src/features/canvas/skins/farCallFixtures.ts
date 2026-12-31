/** A codebase of calls from one folder to another, one per pair of functions */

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

export function crossFolderCalls(count: number): IVMGraph {
  const indices = Array.from({ length: count }, (_, i) => i)
  const nodes = ['a', 'b'].flatMap((folder) => {
    const path = `src/${folder}/code.ts`
    return [
      node(folder, 'file', path),
      ...indices.map((i) => node(`${folder}${i}`, 'function', path, folder)),
    ]
  })
  const calls = indices.map(
    (i): IVMEdge => ({
      id: `a${i}--calls-->b${i}`,
      source: `a${i}`,
      target: `b${i}`,
      type: 'calls',
      lod: 4,
      metadata: {},
    })
  )
  return createGraph(nodes, calls)
}
