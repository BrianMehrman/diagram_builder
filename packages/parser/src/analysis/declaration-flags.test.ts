import { describe, it, expect } from 'vitest'
import { parseContent } from '../parser/file-parser'
import { extractDeclarationFlags } from './declaration-flags'

function flags(code: string, language: 'typescript' | 'javascript' = 'typescript') {
  const { tree } = parseContent(code, language)
  return extractDeclarationFlags(tree)
}

describe('extractDeclarationFlags', () => {
  describe('exported names', () => {
    it('finds declarations exported in place', () => {
      const f = flags(
        `export class A {}\nexport function b() {}\nexport const c = () => 1\nclass Hidden {}`
      )
      expect([...f.exportedNames].sort()).toEqual(['A', 'b', 'c'])
      expect(f.hasExports).toBe(true)
    })

    it('finds names listed in an export clause, by local name', () => {
      const f = flags(
        `class A {}\nfunction b() {}\nfunction hidden() {}\nexport { A, b as renamed }`
      )
      expect([...f.exportedNames].sort()).toEqual(['A', 'b'])
    })

    it('finds a default export of an existing name', () => {
      const f = flags(`class Main {}\nexport default Main`)
      expect([...f.exportedNames]).toEqual(['Main'])
    })

    it('finds exported abstract classes', () => {
      const f = flags(`export abstract class Base {}`)
      expect([...f.exportedNames]).toEqual(['Base'])
    })

    it('does not count a re-export as a local export, but the file still exports', () => {
      const f = flags(`export { x } from './other'`)
      expect(f.exportedNames.size).toBe(0)
      expect(f.hasExports).toBe(true)
    })

    it('reports a file without exports', () => {
      const f = flags(`class A {}`)
      expect(f.hasExports).toBe(false)
      expect(f.exportedNames.size).toBe(0)
    })
  })

  describe('deprecated names', () => {
    it('reads @deprecated from a doc comment above a class, function or constant', () => {
      const f = flags(
        [
          '/** @deprecated use B */',
          'export class A {}',
          '/**',
          ' * Old.',
          ' * @deprecated since 2.0',
          ' */',
          'function old() {}',
          '/** @deprecated */',
          'const fn = () => 1',
          '/** Fine */',
          'function fine() {}',
        ].join('\n')
      )
      expect([...f.deprecatedNames].sort()).toEqual(['A', 'fn', 'old'])
    })

    it('reads @deprecated above a method as Class.method', () => {
      const f = flags(
        ['class A {', '  /** @deprecated */', '  oldMethod() {}', '  fine() {}', '}'].join('\n')
      )
      expect([...f.deprecatedMethods]).toEqual(['A.oldMethod'])
      expect(f.deprecatedNames.size).toBe(0)
    })

    it('does not carry a comment over to a later declaration', () => {
      const f = flags(`/** @deprecated */\nfunction a() {}\nfunction b() {}`)
      expect([...f.deprecatedNames]).toEqual(['a'])
    })

    it('ignores a comment that only mentions the word', () => {
      const f = flags(`// not deprecated at all\nfunction a() {}`)
      expect(f.deprecatedNames.size).toBe(0)
    })

    it('ignores prose that only mentions the tag', () => {
      const f = flags(
        [
          '/**',
          ' * Reads the `@deprecated` tag, which is written @deprecated in docs.',
          ' */',
          'function a() {}',
        ].join('\n')
      )
      expect(f.deprecatedNames.size).toBe(0)
    })

    it('reads a line comment tag', () => {
      const f = flags(`// @deprecated\nfunction a() {}`)
      expect([...f.deprecatedNames]).toEqual(['a'])
    })

    it('works for JavaScript', () => {
      const f = flags(`/** @deprecated */\nexport function a() {}`, 'javascript')
      expect([...f.deprecatedNames]).toEqual(['a'])
    })
  })
})
