import { describe, it, expect } from 'vitest'
import { groupNodesByDirectory } from './smogUtils'
import type { IVMNode } from '../../../../shared/types'

function node(id: string, path: string, complexity?: number): IVMNode {
  return {
    id,
    type: 'file',
    lod: 1,
    position: { x: 0, y: 0, z: 0 },
    metadata: { label: id, path, ...(complexity !== undefined && { complexity }) },
  } as IVMNode
}

describe('groupNodesByDirectory', () => {
  it('groups nodes by the folder of their file, as the city layout names districts', () => {
    const map = groupNodesByDirectory([
      node('a', '/repo/auth/a.ts', 3),
      node('b', '/repo/auth/b.ts', 5),
      node('c', '/repo/billing/c.ts', 9),
    ])
    expect(map.get('/repo/auth')?.map((n) => n.id)).toEqual(['a', 'b'])
    expect(map.get('/repo/billing')?.map((n) => n.id)).toEqual(['c'])
  })

  it('puts classes and functions in the folder of their file', () => {
    const cls = { ...node('k', '/repo/auth/a.ts'), type: 'class' } as IVMNode
    expect(groupNodesByDirectory([cls]).get('/repo/auth')).toHaveLength(1)
  })

  it('names a path without a folder root, like the layout does', () => {
    expect(groupNodesByDirectory([node('x', 'x.ts')]).has('root')).toBe(true)
  })
})
