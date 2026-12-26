import { describe, it, expect } from 'vitest'
import { buildDependencyGraph } from './graph-builder'
import { convertNodes } from '../ivm/node-converter'

const SOURCE = `export class Service {
  simple() {
    return 1
  }
  branchy(a: number) {
    if (a > 1) {
      return a
    }
    while (a < 0) {
      a++
    }
    return 0
  }
}

export function helper(flag: boolean) {
  return flag ? 1 : 2
}
`

function convert(content: string) {
  return convertNodes(buildDependencyGraph([{ filePath: '/src/a.ts', content }]).getNodes())
}

function find(content: string, type: string, label: string) {
  const node = convert(content).find((n) => n.type === type && n.metadata.label === label)
  if (!node) throw new Error(`missing ${type} ${label}`)
  return node.metadata
}

describe('code metrics on graph nodes', () => {
  it('gives a file its line count and its most complex function', () => {
    const file = find(SOURCE, 'file', 'a.ts')
    expect(file.loc).toBe(SOURCE.split('\n').length)
    expect(file.complexity).toBe(3)
  })

  it('gives a class its own size, location and most complex method', () => {
    const cls = find(SOURCE, 'class', 'Service')
    expect(cls.loc).toBe(14)
    expect(cls.complexity).toBe(3)
    expect(cls.location).toMatchObject({ startLine: 1, endLine: 14 })
  })

  it('gives a method its own size and complexity', () => {
    const method = find(SOURCE, 'method', 'Service.simple')
    expect(method.loc).toBe(3)
    expect(method.complexity).toBe(1)
    expect(method.location).toMatchObject({ startLine: 2, endLine: 4 })
  })

  it('gives a function its own size and complexity', () => {
    const fn = find(SOURCE, 'function', 'helper')
    expect(fn.loc).toBe(3)
    expect(fn.complexity).toBe(2)
  })

  it('includes abstract classes and their abstract methods', () => {
    const source = 'export abstract class Base {\n  abstract go(): void\n  run() {}\n}\n'
    const cls = find(source, 'class', 'Base')
    expect(cls.properties?.['isAbstract']).toBe(true)
    expect(cls.properties?.['methods']).toEqual(['go', 'run'])
  })

  it('links a class to the abstract class it extends', () => {
    const graph = buildDependencyGraph([
      { filePath: '/src/a.ts', content: 'abstract class Base {}\nclass Child extends Base {}\n' },
    ])
    expect(graph.getEdges().filter((e) => e.type === 'extends')).toHaveLength(1)
  })
})
