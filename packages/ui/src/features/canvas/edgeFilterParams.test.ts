import { describe, it, expect } from 'vitest'
import { DEFAULT_FILTER, type EdgeFilter } from './edgeFilter'
import { readEdgeFilter, readFilterParams, writeFilterParams } from './edgeFilterParams'

const throughUrl = (filter: EdgeFilter) => {
  const params = new URLSearchParams()
  writeFilterParams(params, filter)
  return readFilterParams(new URLSearchParams(params.toString()))
}

const read = (query: string) => readFilterParams(new URLSearchParams(query))

describe('the edge filter in a URL', () => {
  it('reads a filter back as it was written', () => {
    const filter: EdgeFilter = {
      kinds: { calls: false, imports: true, inheritance: false },
      hideTests: true,
      hideUncertain: true,
      direction: 'out',
      path: ' my dir/a&b#c=d?e+f%20/日本語 ',
    }
    expect(throughUrl(filter)).toEqual(filter)
  })

  it('writes nothing for the default filter, also with a path of spaces', () => {
    for (const filter of [DEFAULT_FILTER, { ...DEFAULT_FILTER, path: '   ' }]) {
      const params = new URLSearchParams()
      writeFilterParams(params, filter)
      expect(params.toString()).toBe('')
    }
  })

  it('ignores wrong values and uses the rest', () => {
    expect(read('hide=foo,tests,&dir=up&touch=src')).toEqual({
      ...DEFAULT_FILTER,
      hideTests: true,
      path: 'src',
    })
    expect(read(`dir=in&touch=${'a'.repeat(201)}`)).toEqual({
      ...DEFAULT_FILTER,
      direction: 'in',
    })
  })
})

describe('the edge filter of a viewpoint link', () => {
  const good: EdgeFilter = {
    kinds: { calls: false, imports: true, inheritance: true },
    path: '(a+)+$',
    hideTests: true,
    direction: 'out',
    hideUncertain: true,
  }

  it.each<[string, unknown]>([
    ['null', null],
    ['kinds that are no object', { ...good, kinds: true }],
    ['a kind that is missing', { ...good, kinds: { calls: true, imports: true } }],
    ['a kind that is no boolean', { ...good, kinds: { ...good.kinds, calls: 'no' } }],
    ['a path that is no text', { ...good, path: 5 }],
    ['a path that is too long', { ...good, path: 'a'.repeat(201) }],
    ['an unknown direction', { ...good, direction: 'up' }],
    ['tests that is no boolean', { ...good, hideTests: 1 }],
    ['uncertain that is missing', { ...good, hideUncertain: undefined }],
  ])('refuses %s', (_name, value) => {
    expect(readEdgeFilter(value)).toBeNull()
  })
})
