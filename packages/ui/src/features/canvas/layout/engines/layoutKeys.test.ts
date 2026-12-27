import { describe, expect, it } from 'vitest'
import {
  compareKeys,
  depthOf,
  folderOf,
  relativeId,
  relativePath,
  sortNodesForLayout,
} from './layoutKeys'
import { createRepoGraph } from '../testing/repoGraph'

describe('relativePath', () => {
  it.each([
    ['/tmp/x1/src/a.ts', '/tmp/x1', 'src/a.ts'],
    ['/tmp/x10/a.ts', '/tmp/x1', '/tmp/x10/a.ts'],
    ['src/a.ts', 'src/', 'a.ts'],
    ['src/a.ts', '', 'src/a.ts'],
    ['src/a.ts', null, 'src/a.ts'],
  ])('%s below %s is %s', (path, root, expected) => {
    expect(relativePath(path, root)).toBe(expected)
  })
})

describe('relativeId', () => {
  it.each([
    ['function:/tmp/x1/src/a.ts:run', '/tmp/x1', 'function:src/a.ts:run'],
    ['file:/tmp/x10/a.ts', '/tmp/x1', 'file:/tmp/x10/a.ts'],
    ['external:react', '/tmp/x1', 'external:react'],
    ['file-1', null, 'file-1'],
  ])('%s below %s is %s', (id, root, expected) => {
    expect(relativeId(id, root)).toBe(expected)
  })
})

describe('folderOf and depthOf', () => {
  it.each([
    ['a.ts', '.', 0],
    ['src/a.ts', 'src', 1],
    ['src/api/a.ts', 'src/api', 2],
  ])('%s is in %s, %i folders deep', (path, folder, depth) => {
    expect(folderOf(path)).toBe(folder)
    expect(depthOf(path)).toBe(depth)
  })
})

describe('compareKeys', () => {
  it('orders by character code, not by language', () => {
    expect(['b', 'a', 'B', 'é'].sort(compareKeys)).toEqual(['B', 'a', 'b', 'é'])
  })
})

describe('sortNodesForLayout', () => {
  it('sorts by path, then by id, and leaves the input alone', () => {
    const { nodes } = createRepoGraph({ files: { 'b.ts': 0, 'a.ts': 1 } })
    const before = [...nodes]

    expect(sortNodesForLayout(nodes, '/repo').map((n) => n.id)).toEqual([
      'file:/repo/a.ts',
      'function:/repo/a.ts:fn0',
      'file:/repo/b.ts',
    ])
    expect(nodes).toEqual(before)
  })
})
