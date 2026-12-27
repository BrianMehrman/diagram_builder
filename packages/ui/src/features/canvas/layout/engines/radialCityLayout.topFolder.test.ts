import { describe, it, expect } from 'vitest'
import type { IVMGraph, IVMNode } from '../../../../shared/types'
import { RadialCityLayoutEngine } from './radialCityLayout'
import type { BlockLayout } from '../types'

function file(path: string): IVMNode {
  return {
    id: path,
    type: 'file',
    metadata: { label: path, path, properties: {} },
    lod: 0,
    position: { x: 0, y: 0, z: 0 },
  }
}

function fn(parent: IVMNode, name: string): IVMNode {
  return {
    id: `${parent.id}#${name}`,
    type: 'function',
    parentId: parent.id,
    metadata: { label: name, path: parent.metadata.path, properties: {} },
    lod: 0,
    position: { x: 0, y: 0, z: 0 },
  }
}

function graphOf(nodes: IVMNode[]): IVMGraph {
  return {
    nodes,
    edges: [],
    metadata: {
      name: 'Test',
      schemaVersion: '1.0.0',
      generatedAt: new Date().toISOString(),
      rootPath: '',
      stats: {
        totalNodes: nodes.length,
        totalEdges: 0,
        nodesByType: {} as never,
        edgesByType: {} as never,
      },
      languages: [],
    },
    bounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } },
  }
}

const overlaps = (a: BlockLayout, b: BlockLayout) =>
  Math.abs(a.position.x - b.position.x) < (a.footprint.width + b.footprint.width) / 2 - 1e-6 &&
  Math.abs(a.position.z - b.position.z) < (a.footprint.depth + b.footprint.depth) / 2 - 1e-6

function withFunctions(paths: string[], perFile = 3): IVMNode[] {
  return paths.flatMap((p) => {
    const f = file(p)
    return [f, ...Array.from({ length: perFile }, (_, i) => fn(f, `fn${i}`))]
  })
}

const engine = new RadialCityLayoutEngine()

function entryAndRest(result: ReturnType<RadialCityLayoutEngine['layout']>, entryIds: string[]) {
  const blocks = result.districts.flatMap((d) => d.blocks)
  const entry = blocks.filter((b) => entryIds.includes(b.fileId))
  const rest = blocks.filter((b) => !entryIds.includes(b.fileId))
  return { entry, rest }
}

describe('files in the top-most folder', () => {
  it('gives each one a plot with its children', () => {
    const nodes = withFunctions(['index.ts', 'config.ts', 'src/a/x.ts', 'src/b/y.ts'])
    const result = engine.layout(graphOf(nodes))
    const { entry } = entryAndRest(result, ['index.ts', 'config.ts'])
    expect(entry.map((b) => b.fileId).sort()).toEqual(['config.ts', 'index.ts'])
    for (const block of entry) {
      expect(block.children).toHaveLength(3)
      for (const child of block.children) {
        const abs = result.positions.get(child.nodeId)!
        expect(abs.x).toBeCloseTo(block.position.x + child.localPosition.x)
        expect(abs.z).toBeCloseTo(block.position.z + child.localPosition.z)
      }
    }
  })

  it('shows every file when all files are in one folder', () => {
    const paths = Array.from({ length: 5 }, (_, i) => `f${i}.ts`)
    const result = engine.layout(graphOf(withFunctions(paths)))
    expect(
      result.districts
        .flatMap((d) => d.blocks)
        .map((b) => b.fileId)
        .sort()
    ).toEqual(paths)
  })

  it('shows a single file', () => {
    const result = engine.layout(graphOf(withFunctions(['only.ts'])))
    expect(result.districts.flatMap((d) => d.blocks)).toHaveLength(1)
  })

  it.each([2, 12, 150])('keeps %i top-level plots off each other and off the districts', (n) => {
    const entryPaths = Array.from({ length: n }, (_, i) => `top${i}.ts`)
    const deep = Array.from({ length: 40 }, (_, i) => `src/d${i % 6}/f${i}.ts`)
    // Varying sizes so the plots have different footprints
    const nodes = [
      ...entryPaths.flatMap((p, i) => {
        const f = file(p)
        return [f, ...Array.from({ length: (i * 7) % 40 }, (_, j) => fn(f, `fn${j}`))]
      }),
      ...withFunctions(deep, 6),
    ]
    const result = engine.layout(graphOf(nodes))
    const { entry, rest } = entryAndRest(result, entryPaths)
    expect(entry).toHaveLength(n)
    for (let i = 0; i < entry.length; i++) {
      for (let j = i + 1; j < entry.length; j++) {
        expect(overlaps(entry[i]!, entry[j]!), `${entry[i]!.fileId} vs ${entry[j]!.fileId}`).toBe(
          false
        )
      }
      for (const other of rest) {
        expect(overlaps(entry[i]!, other), `${entry[i]!.fileId} vs ${other.fileId}`).toBe(false)
      }
    }
  })

  it('keeps the plots inside the ring districts when only some folders exist', () => {
    const result = engine.layout(graphOf(withFunctions(['a.ts', 'b.ts', 'src/x.ts'])))
    const { entry, rest } = entryAndRest(result, ['a.ts', 'b.ts'])
    for (const e of entry) for (const r of rest) expect(overlaps(e, r)).toBe(false)
  })
})
