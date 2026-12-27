import { describe, expect, it } from 'vitest'
import { parseContent } from '../parser/file-parser'
import { extractDeclarationFlags } from './declaration-flags'
import { extractTopLevelDeclarations } from './declaration-extractor'

const extract = (code: string) => extractTopLevelDeclarations(parseContent(code, 'typescript').tree)
const variableNames = (code: string) => extract(code).variables.map((v) => v.name)

describe('extractTopLevelDeclarations', () => {
  it('finds interfaces with their members and lines', () => {
    const { interfaces } = extract(
      'export interface Shape<T> extends Base<T> {\n  name: string\n  area(): number\n}\ninterface Base<T> { value: T }'
    )
    expect(interfaces).toEqual([
      { name: 'Shape', methods: ['area'], properties: ['name'], startLine: 1, endLine: 4, loc: 4 },
      { name: 'Base', methods: [], properties: ['value'], startLine: 5, endLine: 5, loc: 1 },
    ])
  })

  it('joins an interface that is declared in parts', () => {
    const { interfaces } = extract('interface A { x: number }\ninterface A { y(): void }')
    expect(interfaces).toHaveLength(1)
    expect(interfaces[0]).toMatchObject({ methods: ['y'], properties: ['x'] })
  })

  it.each(['enum E { A, B = 2 }', 'export const enum E { A, B }', 'declare enum E { A, B }'])(
    'finds the enum in %s',
    (code) => expect(extract(code).enums).toMatchObject([{ name: 'E', members: ['A', 'B'] }])
  )

  it('finds variables of each kind', () => {
    const code = 'const a = 1\nlet b: string\nvar c = 2, d = 3\ndeclare const e: number'
    expect(extract(code).variables.map((v) => [v.name, v.kind])).toEqual([
      ['a', 'const'],
      ['b', 'let'],
      ['c', 'var'],
      ['d', 'var'],
      ['e', 'const'],
    ])
  })

  it('finds every name of a destructured declaration', () => {
    expect(variableNames('export const { a, b: c, d = 1, ...e } = x, [f, [g], h = 2] = y')).toEqual(
      ['a', 'c', 'd', 'e', 'f', 'g', 'h']
    )
  })

  it('leaves out everything that is not at the top level', () => {
    const code = `
      function run() { const local = 1; interface Local {} ; enum L { A } }
      const f = () => { const local = 1 }
      if (x) { const local = 1 }
      for (const local of x) {}
      class A { m() { const local = 1 } }
      namespace N { export const local = 1 }`
    expect(variableNames(code)).toEqual(['f'])
    expect(extract(code).interfaces).toEqual([])
    expect(extract(code).enums).toEqual([])
  })

  it('marks variables that hold a function, and only those', () => {
    const code = `const a = () => 1, b = function () {}, c = function* () {}
      const d = memo(() => 1), e = [() => 1]`
    expect(extract(code).variables.map((v) => v.holdsFunction)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ])
  })

  it('takes a require call for an import', () => {
    expect(variableNames("const fs = require('fs')\nconst port = 1")).toEqual(['port'])
  })

  it('handles an empty file', () => {
    expect(extract('')).toEqual({ interfaces: [], enums: [], variables: [] })
  })
})

describe('exports and deprecation of the same declarations', () => {
  const flags = (code: string) => extractDeclarationFlags(parseContent(code, 'typescript').tree)

  it('knows which are exported', () => {
    const code = `export interface A {}
      export enum B { X }
      export const { c, d: e } = x
      export declare const f: string
      export default interface G {}
      interface H {}
      enum I { X }
      export type { H }`
    expect([...flags(code).exportedNames].sort()).toEqual(['A', 'B', 'G', 'H', 'c', 'e', 'f'])
  })

  it('knows which are deprecated', () => {
    const code = `/** @deprecated use B */
      export interface A {}
      /** @deprecated */
      enum B { X }
      /** @deprecated */
      export declare const c: string
      interface D {}`
    expect([...flags(code).deprecatedNames].sort()).toEqual(['A', 'B', 'c'])
  })
})
