import { describe, it, expect } from 'vitest'
import { buildDependencyGraph } from './graph-builder'

const SOURCE = `
/** @deprecated use Fresh */
export class Old {
  /** @deprecated */
  legacy() {}
  current() {}
}
export class Fresh {}
class Internal {}
export function used() {}
/** @deprecated */
function oldHelper() {}
`

function nodeNamed(name: string) {
  const graph = buildDependencyGraph([{ filePath: '/src/a.ts', content: SOURCE }])
  const node = graph.getNodes().find((n) => n.name === name)
  if (!node) throw new Error(`no node ${name}`)
  return node
}

describe('isExported and isDeprecated from source', () => {
  it('marks exported and unexported classes and functions', () => {
    expect(nodeNamed('Old').metadata.isExported).toBe(true)
    expect(nodeNamed('Fresh').metadata.isExported).toBe(true)
    expect(nodeNamed('Internal').metadata.isExported).toBe(false)
    expect(nodeNamed('used').metadata.isExported).toBe(true)
    expect(nodeNamed('oldHelper').metadata.isExported).toBe(false)
  })

  it('marks deprecated classes, functions and methods, and explicitly not the rest', () => {
    expect(nodeNamed('Old').metadata.isDeprecated).toBe(true)
    expect(nodeNamed('Fresh').metadata.isDeprecated).toBe(false)
    expect(nodeNamed('oldHelper').metadata.isDeprecated).toBe(true)
    expect(nodeNamed('used').metadata.isDeprecated).toBe(false)
    expect(nodeNamed('Old.legacy').metadata.isDeprecated).toBe(true)
    expect(nodeNamed('Old.current').metadata.isDeprecated).toBe(false)
  })

  it('marks a file that exports', () => {
    expect(nodeNamed('a.ts').metadata.isExported).toBe(true)
    const plain = buildDependencyGraph([{ filePath: '/src/b.ts', content: 'const x = 1' }])
    expect(plain.getNodes().find((n) => n.type === 'file')?.metadata.isExported).toBe(false)
  })

  it('leaves the flags out of a file that could not be analysed', () => {
    const graph = buildDependencyGraph([
      { filePath: '/src/big.ts', content: '', skipReason: 'big' },
    ])
    const file = graph.getNodes().find((n) => n.type === 'file')
    expect(file?.metadata.isExported).toBeUndefined()
  })
})
