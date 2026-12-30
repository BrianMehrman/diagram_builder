import { describe, it, expect } from 'vitest'
import { isBaseClass } from './inheritanceUtils'

const edges = [
  { source: 'A', target: 'B', type: 'extends' },
  { source: 'C', target: 'B', type: 'implements' },
  { source: 'D', target: 'E', type: 'imports' },
]

describe('isBaseClass', () => {
  it('true when node is target of inheritance edge', () => {
    expect(isBaseClass('B', edges)).toBe(true)
  })
  it('false for non-inheritance target', () => {
    expect(isBaseClass('E', edges)).toBe(false)
  })
  it('false for source of inheritance edge', () => {
    expect(isBaseClass('A', edges)).toBe(false)
  })
})
