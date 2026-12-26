import { describe, it, expect } from 'vitest'
import { parseContent } from '../parser/file-parser'
import { calculateComplexityForFunction } from './complexity'

function complexityOf(body: string): number {
  const { tree } = parseContent(`function sample(a, b, items) {\n${body}\n}`, 'javascript')
  return calculateComplexityForFunction(tree.rootNode)
}

describe('calculateComplexityForFunction', () => {
  it('scores a function with no decisions as 1', () => {
    expect(complexityOf('return a')).toBe(1)
  })

  it.each([
    ['if', 'if (a) { b() }'],
    ['while', 'while (a) { b() }'],
    ['do-while', 'do { b() } while (a)'],
    ['for', 'for (let i = 0; i < a; i++) { b() }'],
    ['for-of', 'for (const item of items) { b(item) }'],
    ['for-in', 'for (const key in items) { b(key) }'],
    ['catch', 'try { a() } catch (e) { b(e) }'],
    ['ternary', 'return a ? 1 : 2'],
    ['&&', 'return a && b'],
    ['||', 'return a || b'],
  ])('adds one for %s', (_name, body) => {
    expect(complexityOf(body)).toBe(2)
  })

  it('does not count a plain else', () => {
    expect(complexityOf('if (a) { b() } else { a() }')).toBe(2)
  })

  it('counts each else-if once', () => {
    expect(complexityOf('if (a) { b() } else if (b) { a() }')).toBe(3)
    expect(complexityOf('if (a) {} else if (b) {} else if (items) {} else {}')).toBe(4)
  })

  it('counts each switch case once', () => {
    expect(complexityOf('switch (a) { case 1: b(); break; case 2: a(); break }')).toBe(3)
  })

  it('does not count the switch default', () => {
    expect(complexityOf('switch (a) { case 1: b(); break; default: a() }')).toBe(2)
  })
})
