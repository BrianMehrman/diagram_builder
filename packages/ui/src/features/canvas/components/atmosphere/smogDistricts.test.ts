import { describe, it, expect } from 'vitest'
import { groupNodesByDistrict } from './smogUtils'
import { RadialCityLayoutEngine, ENTRY_DISTRICT_ID } from '../../layout/engines/radialCityLayout'
import type { IVMGraph, IVMNode } from '../../../../shared/types'
import type { DistrictLayout } from '../../layout/types'

function node(
  id: string,
  type: IVMNode['type'],
  path: string,
  extra: Partial<IVMNode['metadata']> = {}
) {
  return {
    id,
    type,
    lod: 1,
    position: { x: 0, y: 0, z: 0 },
    metadata: { label: id, path, ...extra },
  } as IVMNode
}

function graphOf(nodes: IVMNode[]): IVMGraph {
  return {
    nodes,
    edges: [],
    metadata: {
      name: 't',
      schemaVersion: '1.0.0',
      generatedAt: '',
      rootPath: '/repo',
      languages: [],
      stats: { totalNodes: nodes.length, totalEdges: 0, nodesByType: {}, edgesByType: {} },
    },
    bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } },
  } as unknown as IVMGraph
}

/** A file with one class in it, as an import produces them */
function fileWithClass(path: string): IVMNode[] {
  return [
    node(path, 'file', path),
    { ...node(`${path}#C`, 'class', path, { complexity: 7 }), parentId: path },
  ]
}

function layoutOf(paths: string[]) {
  const nodes = paths.flatMap(fileWithClass)
  const result = new RadialCityLayoutEngine().layout(graphOf(nodes), {})
  return {
    districts: result.districts as DistrictLayout[],
    nodeMap: new Map(nodes.map((n) => [n.id, n])),
  }
}

const idsOf = (map: Map<string, IVMNode[]>, key: string) =>
  (map.get(key) ?? []).map((n) => n.id).sort()

describe('groupNodesByDistrict', () => {
  it('gives top-level files to the "." district', () => {
    const { districts, nodeMap } = layoutOf(['index.ts', 'util.ts', 'src/a.ts', 'lib/b.ts'])
    const map = groupNodesByDistrict(districts, nodeMap)
    expect(idsOf(map, ENTRY_DISTRICT_ID)).toEqual(
      ['index.ts', 'index.ts#C', 'util.ts', 'util.ts#C'].sort()
    )
  })

  it('does not put files of a shared folder in the entry district just because they are shallowest', () => {
    // Every file is at the same depth and shares src/: the layout still decides where they go
    const { districts, nodeMap } = layoutOf(['src/a.ts', 'src/b.ts', 'src/c.ts'])
    const map = groupNodesByDistrict(districts, nodeMap)
    for (const district of districts) {
      const placed = district.blocks.flatMap((b) => [b.fileId, ...b.children.map((c) => c.nodeId)])
      expect(idsOf(map, district.arc.id)).toEqual(
        [...new Set(placed)].filter((id) => nodeMap.has(id)).sort()
      )
    }
    const all = [...map.values()].flat().map((n) => n.id)
    expect(new Set(all).size).toBe(all.length)
    expect(all).toHaveLength(6)
  })

  it('keeps each district to its own files', () => {
    const { districts, nodeMap } = layoutOf([
      'top.ts',
      'auth/x/a.ts',
      'auth/x/b.ts',
      'auth/x/c.ts',
      'auth/x/d.ts',
      'billing/y/e.ts',
      'billing/y/f.ts',
      'billing/y/g.ts',
      'billing/y/h.ts',
    ])
    const map = groupNodesByDistrict(districts, nodeMap)
    const ids = (key: string) => idsOf(map, key)
    expect(ids('auth/x')).toEqual(
      ['a', 'b', 'c', 'd'].flatMap((f) => [`auth/x/${f}.ts`, `auth/x/${f}.ts#C`]).sort()
    )
    expect(ids('billing/y')).toEqual(
      ['e', 'f', 'g', 'h'].flatMap((f) => [`billing/y/${f}.ts`, `billing/y/${f}.ts#C`]).sort()
    )
    expect(ids(ENTRY_DISTRICT_ID)).toEqual(['top.ts', 'top.ts#C'])
  })

  it('counts the files of a compound district, which are merged into one plot', () => {
    const { districts, nodeMap } = layoutOf([
      'top.ts',
      'tiny/x/a.ts',
      'tiny/x/b.ts',
      'big/y/c.ts',
      'big/y/d.ts',
      'big/y/e.ts',
      'big/y/f.ts',
    ])
    const tiny = districts.find((d) => d.arc.id === 'tiny/x')
    expect(tiny?.isCompound).toBe(true)
    expect(tiny?.blocks).toHaveLength(1)
    expect(idsOf(groupNodesByDistrict(districts, nodeMap), 'tiny/x')).toEqual([
      'tiny/x/a.ts',
      'tiny/x/a.ts#C',
      'tiny/x/b.ts',
      'tiny/x/b.ts#C',
    ])
  })
})
