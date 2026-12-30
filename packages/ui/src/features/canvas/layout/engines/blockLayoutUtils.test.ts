import { describe, it, expect } from 'vitest'
import type { IVMNode } from '../../../../shared/types'
import {
  calculateBlockFootprint,
  placeChildrenInGrid,
  buildFileBlockHierarchy,
  chooseDrawnChildren,
  MAX_DRAWN_CHILDREN,
} from './blockLayoutUtils'
import { getBuildingConfig } from '../../components/buildingGeometry'
import { BUILDING_Y_OFFSET } from '../../views/cityViewUtils'
import { createRepoGraph } from '../testing/repoGraph'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeNode(id: string, type: IVMNode['type'], opts: { parentId?: string } = {}): IVMNode {
  return {
    id,
    type,
    metadata: { label: id, path: `src/${id}.ts` },
    lod: 0,
    position: { x: 0, y: 0, z: 0 },
    parentId: opts.parentId,
  }
}

function makeFileNode(id: string, opts: { parentId?: string } = {}): IVMNode {
  return makeNode(id, 'file', opts)
}

// ---------------------------------------------------------------------------
// calculateBlockFootprint
// ---------------------------------------------------------------------------

describe('calculateBlockFootprint', () => {
  it('returns minimum 4x4 for zero children', () => {
    const fp = calculateBlockFootprint(0, [])
    expect(fp).toEqual({ width: 4, depth: 4 })
  })

  it('returns minimum 4x4 for a single function child', () => {
    const fp = calculateBlockFootprint(1, ['function'])
    // sqrt(1)*2+2 = 4 → clamped to 4
    expect(fp.width).toBe(4)
    expect(fp.depth).toBe(4)
  })

  it('weights classes at 1.5x', () => {
    const fpClasses = calculateBlockFootprint(4, ['class', 'class', 'class', 'class'])
    const fpFuncs = calculateBlockFootprint(4, ['function', 'function', 'function', 'function'])
    // 4 classes = 6.0 weighted → ceil(sqrt(6))*2+2 = ceil(2.449)*2+2 = 3*2+2 = 8
    // 4 functions = 4.0 weighted → ceil(sqrt(4))*2+2 = 2*2+2 = 6
    expect(fpClasses.width).toBeGreaterThan(fpFuncs.width)
  })

  it('weights interfaces at 1.5x', () => {
    const fp = calculateBlockFootprint(2, ['interface', 'interface'])
    // 2 interfaces = 3.0 weighted → ceil(sqrt(3))*2+2 = 2*2+2 = 6
    expect(fp.width).toBe(6)
  })

  it('weights class (incl. abstract) at 1.5x', () => {
    const fp = calculateBlockFootprint(1, ['class'])
    // 1.5 weighted → ceil(sqrt(1.5))*2+2 = ceil(1.22)*2+2 = 2*2+2 = 6
    expect(fp.width).toBe(6)
  })

  it('is at most 20 wide up to 100 children, and at most 130 for any number', () => {
    const sizeOf = (count: number, type: IVMNode['type'] = 'variable') =>
      calculateBlockFootprint(count, Array<IVMNode['type']>(count).fill(type)).width
    expect(sizeOf(100, 'class')).toBe(20)
    expect(sizeOf(101)).toBeGreaterThan(20)
    expect(sizeOf(MAX_DRAWN_CHILDREN)).toBe(130)
    expect(sizeOf(10_000)).toBe(130)
  })

  // Golden numbers: stored cities have these sizes (14-15, AC-2)
  it.each([
    [1, 4],
    [2, 6],
    [10, 10],
    [50, 18],
    [81, 20],
    [100, 20],
  ])('gives a file with %i constants a plot of %i, as always', (count, size) => {
    const types = Array<IVMNode['type']>(count).fill('variable')
    expect(calculateBlockFootprint(count, types)).toEqual({ width: size, depth: size })
  })

  it('returns square footprints (width === depth)', () => {
    const fp = calculateBlockFootprint(10, Array(10).fill('function'))
    expect(fp.width).toBe(fp.depth)
  })
})

// ---------------------------------------------------------------------------
// placeChildrenInGrid
// ---------------------------------------------------------------------------

describe('placeChildrenInGrid', () => {
  it('returns empty array for no children', () => {
    const result = placeChildrenInGrid([], { width: 4, depth: 4 })
    expect(result).toEqual([])
  })

  it('places single child at center of block', () => {
    const child = makeNode('c1', 'function')
    const result = placeChildrenInGrid([child], { width: 4, depth: 4 })

    expect(result).toHaveLength(1)
    expect(result[0]!.nodeId).toBe('c1')
    // 1x1 grid, cell center: (0.5*4 - 2, 0.5*4 - 2) = (0, 0)
    expect(result[0]!.localPosition.x).toBe(0)
    expect(result[0]!.localPosition.z).toBe(0)
    expect(result[0]!.localPosition.y).toBe(BUILDING_Y_OFFSET)
  })

  it('places 4 children in a 2x2 grid', () => {
    const children = ['a', 'b', 'c', 'd'].map((id) => makeNode(id, 'function'))
    const result = placeChildrenInGrid(children, { width: 8, depth: 8 })

    expect(result).toHaveLength(4)
    // All positions should be within footprint bounds
    for (const r of result) {
      expect(Math.abs(r.localPosition.x)).toBeLessThanOrEqual(4)
      expect(Math.abs(r.localPosition.z)).toBeLessThanOrEqual(4)
    }
  })

  it('sorts children by ID for determinism', () => {
    const children = [
      makeNode('z', 'function'),
      makeNode('a', 'function'),
      makeNode('m', 'function'),
    ]
    const result = placeChildrenInGrid(children, { width: 6, depth: 6 })

    expect(result[0]!.nodeId).toBe('a')
    expect(result[1]!.nodeId).toBe('m')
    expect(result[2]!.nodeId).toBe('z')
  })

  it('places all children within footprint bounds', () => {
    const children = Array.from({ length: 9 }, (_, i) => makeNode(`n${i}`, 'function'))
    const fp = { width: 10, depth: 10 }
    const result = placeChildrenInGrid(children, fp)

    for (const r of result) {
      expect(r.localPosition.x).toBeGreaterThanOrEqual(-fp.width / 2)
      expect(r.localPosition.x).toBeLessThanOrEqual(fp.width / 2)
      expect(r.localPosition.z).toBeGreaterThanOrEqual(-fp.depth / 2)
      expect(r.localPosition.z).toBeLessThanOrEqual(fp.depth / 2)
    }
  })

  it('does not produce overlapping positions', () => {
    const children = Array.from({ length: 7 }, (_, i) => makeNode(`n${i}`, 'function'))
    const result = placeChildrenInGrid(children, { width: 10, depth: 10 })

    const positions = new Set<string>()
    for (const r of result) {
      const key = `${r.localPosition.x},${r.localPosition.z}`
      expect(positions.has(key)).toBe(false)
      positions.add(key)
    }
  })
})

// ---------------------------------------------------------------------------
// buildFileBlockHierarchy
// ---------------------------------------------------------------------------

describe('buildFileBlockHierarchy', () => {
  it('assigns children to their parent file', () => {
    const nodes: IVMNode[] = [
      makeFileNode('f1'),
      makeNode('c1', 'class', { parentId: 'f1' }),
      makeNode('m1', 'method', { parentId: 'c1' }),
    ]

    const result = buildFileBlockHierarchy(nodes)

    expect(result.fileBlocks.get('f1')).toHaveLength(2)
    expect(result.orphans).toHaveLength(0)
    expect(result.cycleBreaks).toHaveLength(0)
  })

  it('walks parentId chain to find owning file', () => {
    const nodes: IVMNode[] = [
      makeFileNode('f1'),
      makeNode('c1', 'class', { parentId: 'f1' }),
      makeNode('m1', 'method', { parentId: 'c1' }),
    ]

    const result = buildFileBlockHierarchy(nodes)

    // m1 → c1 → f1, so m1 should be under f1
    const f1Children = result.fileBlocks.get('f1')!
    expect(f1Children.some((n) => n.id === 'm1')).toBe(true)
  })

  it('finds the file by path when there is no parentId', () => {
    const graph = createRepoGraph({ files: { 'src/a.ts': 2, 'src/b.ts': 1 } })

    const { fileBlocks, orphans } = buildFileBlockHierarchy(graph.nodes)

    expect(fileBlocks.get('file:/repo/src/a.ts')?.map((n) => n.id)).toEqual([
      'function:/repo/src/a.ts:fn0',
      'function:/repo/src/a.ts:fn1',
    ])
    expect(fileBlocks.get('file:/repo/src/b.ts')).toHaveLength(1)
    expect(orphans).toEqual([])
  })

  it('finds the file by path when the parent chain ends at a class', () => {
    const graph = createRepoGraph({ files: { 'src/a.ts': 0 } })
    const path = '/repo/src/a.ts'
    const placed = (id: string, type: 'class' | 'method', parentId?: string): IVMNode => ({
      ...makeNode(id, type, parentId ? { parentId } : {}),
      metadata: { label: id, path },
    })

    const { fileBlocks, orphans } = buildFileBlockHierarchy([
      ...graph.nodes,
      placed('c1', 'class'),
      placed('m1', 'method', 'c1'),
    ])

    expect(fileBlocks.get(`file:${path}`)?.map((n) => n.id)).toEqual(['c1', 'm1'])
    expect(orphans).toEqual([])
  })

  it('collects orphans with missing parentId', () => {
    const nodes: IVMNode[] = [makeFileNode('f1'), makeNode('orphan', 'function')]

    const result = buildFileBlockHierarchy(nodes)

    expect(result.orphans).toHaveLength(1)
    expect(result.orphans[0]!.id).toBe('orphan')
  })

  it('collects orphans whose parentId references a non-existent node', () => {
    const nodes: IVMNode[] = [
      makeFileNode('f1'),
      makeNode('orphan', 'function', { parentId: 'missing' }),
    ]

    const result = buildFileBlockHierarchy(nodes)

    expect(result.orphans).toHaveLength(1)
    expect(result.orphans[0]!.id).toBe('orphan')
  })

  it('detects cycles and breaks them', () => {
    // Create a cycle: c1 -> c2 -> c1
    const nodes: IVMNode[] = [
      makeFileNode('f1'),
      { ...makeNode('c1', 'class', { parentId: 'c2' }) },
      { ...makeNode('c2', 'class', { parentId: 'c1' }) },
    ]

    const result = buildFileBlockHierarchy(nodes)

    expect(result.cycleBreaks.length).toBeGreaterThan(0)
    // Cycled nodes become orphans
    expect(result.orphans.length).toBeGreaterThan(0)
  })

  it('returns empty collections for empty input', () => {
    const result = buildFileBlockHierarchy([])

    expect(result.fileBlocks.size).toBe(0)
    expect(result.orphans).toHaveLength(0)
    expect(result.cycleBreaks).toHaveLength(0)
  })

  it('handles file-only input with no children', () => {
    const nodes: IVMNode[] = [makeFileNode('f1'), makeFileNode('f2')]

    const result = buildFileBlockHierarchy(nodes)

    expect(result.fileBlocks.size).toBe(2)
    expect(result.fileBlocks.get('f1')).toHaveLength(0)
    expect(result.fileBlocks.get('f2')).toHaveLength(0)
  })

  it('assigns children to correct files when multiple files exist', () => {
    const nodes: IVMNode[] = [
      makeFileNode('f1'),
      makeFileNode('f2'),
      makeNode('c1', 'class', { parentId: 'f1' }),
      makeNode('c2', 'class', { parentId: 'f2' }),
    ]

    const result = buildFileBlockHierarchy(nodes)

    expect(result.fileBlocks.get('f1')!.map((n) => n.id)).toEqual(['c1'])
    expect(result.fileBlocks.get('f2')!.map((n) => n.id)).toEqual(['c2'])
  })
})

// ---------------------------------------------------------------------------
// Files with thousands of things (14-15)
// ---------------------------------------------------------------------------

describe('a file with very many children', () => {
  const constants = (count: number) =>
    Array.from({ length: count }, (_, i) => makeNode(`c${String(i).padStart(5, '0')}`, 'variable'))
  const place = (children: IVMNode[]) =>
    placeChildrenInGrid(
      children,
      calculateBlockFootprint(
        children.length,
        children.map(({ type }) => type)
      )
    )

  it.each([101, 2000, MAX_DRAWN_CHILDREN])('shows %i constants without overlap', (count) => {
    const children = constants(count)
    const { width } = getBuildingConfig(children[0]!).geometry
    const at = place(children).map(({ localPosition }) => localPosition)
    let nearest = Infinity
    for (const [i, a] of at.entries()) {
      for (let j = i + 1; j < at.length; j++) {
        nearest = Math.min(nearest, Math.hypot(a.x - at[j]!.x, a.z - at[j]!.z))
      }
    }
    expect(nearest).toBeGreaterThanOrEqual(width)
  })

  it('keeps the places of 50 and of 100 children', () => {
    const golden = (count: number, index: number) => place(constants(count))[index]!.localPosition
    expect(golden(50, 0)).toEqual({ x: -7.875, y: BUILDING_Y_OFFSET, z: -7.875 })
    expect(golden(50, 49)).toEqual({ x: -5.625, y: BUILDING_Y_OFFSET, z: 5.625 })
    expect(golden(100, 0)).toEqual({ x: -9, y: BUILDING_Y_OFFSET, z: -9 })
    expect(golden(100, 99)).toEqual({ x: 9, y: BUILDING_Y_OFFSET, z: 9 })
  })

  it('draws all children up to the maximum', () => {
    const children = constants(MAX_DRAWN_CHILDREN)
    expect(chooseDrawnChildren(children)).toEqual({ drawn: children, hidden: [] })
  })

  it('leaves out constants before classes and functions, whatever the order', () => {
    const children = [
      ...constants(MAX_DRAWN_CHILDREN),
      makeNode('zClass', 'class'),
      makeNode('zFunction', 'function'),
    ]
    const { drawn, hidden } = chooseDrawnChildren(children)
    expect(drawn).toHaveLength(MAX_DRAWN_CHILDREN)
    expect(drawn.map(({ id }) => id)).toEqual(expect.arrayContaining(['zClass', 'zFunction']))
    expect(hidden.map(({ id }) => id)).toEqual(['c02702', 'c02703'])
    const again = chooseDrawnChildren([...children].reverse())
    expect(new Set(again.drawn)).toEqual(new Set(drawn))
  })
})
