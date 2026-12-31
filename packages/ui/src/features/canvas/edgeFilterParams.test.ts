import { describe, it, expect } from 'vitest'
import { DEFAULT_FILTER, type EdgeFilter } from './edgeFilter'
import { readEdgeFilter, readFilterParams, writeFilterParams } from './edgeFilterParams'

const throughUrl = (filter: EdgeFilter) => {
  const params = new URLSearchParams()
  writeFilterParams(params, filter)
  return readFilterParams(new URLSearchParams(params.toString()))
}

const read = (query: string) => readFilterParams(new URLSearchParams(query))

/** Every combination of the switches, the directions and some paths */
const filters: EdgeFilter[] = []
for (let bits = 0; bits < 32; bits++) {
  const on = (bit: number) => (bits & (1 << bit)) !== 0
  for (const direction of ['both', 'out', 'in'] as const) {
    for (const path of ['', 'packages/api', ' my dir/a&b#c=d?e+f%20 ', 'src/日本語/café']) {
      filters.push({
        kinds: { calls: !on(0), imports: !on(1), inheritance: !on(2) },
        hideTests: on(3),
        hideUncertain: on(4),
        direction,
        path,
      })
    }
  }
}

describe('the edge filter in a URL', () => {
  it('reads every filter back as it was written', () => {
    for (const filter of filters) {
      expect(throughUrl(filter) ?? DEFAULT_FILTER).toEqual(filter)
    }
  })

  it('writes nothing for the default filter, also with a path of spaces', () => {
    for (const filter of [DEFAULT_FILTER, { ...DEFAULT_FILTER, path: '   ' }]) {
      const params = new URLSearchParams()
      writeFilterParams(params, filter)
      expect(params.toString()).toBe('')
    }
  })

  it('is nothing for a query without a filter', () => {
    expect(read('layout=city&cx=1')).toBeNull()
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
    expect(read(`touch=${'a'.repeat(200)}`)?.path).toHaveLength(200)
    expect(read('hide=foo&dir=up')).toBeNull()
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

  it('accepts a filter and drops what it does not know', () => {
    expect(readEdgeFilter(good)).toEqual(good)
    const extra = { ...good, extra: 1, kinds: { ...good.kinds, other: false } }
    expect(readEdgeFilter(extra)).toEqual(good)
  })

  it.each<[string, unknown]>([
    ['no object', 'calls'],
    ['null', null],
    ['a list', [good]],
    ['nothing in it', {}],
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
