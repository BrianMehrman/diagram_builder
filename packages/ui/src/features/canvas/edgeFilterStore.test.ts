import { beforeEach, describe, expect, it } from 'vitest'
import { useEdgeFilterStore } from './edgeFilterStore'
import { isDefaultFilter } from './edgeFilter'

const store = () => useEdgeFilterStore.getState()

describe('useEdgeFilterStore', () => {
  beforeEach(() => store().resetFilter())

  it('shows every kind at the start', () => {
    expect(store().filter.kinds).toEqual({ calls: true, imports: true, inheritance: true })
  })

  it('switches one kind off and on again, and leaves the others', () => {
    store().toggleKind('imports')
    expect(store().filter.kinds).toEqual({ calls: true, imports: false, inheritance: true })
    store().toggleKind('imports')
    expect(store().filter.kinds.imports).toBe(true)
  })

  it('keeps the chosen connection when the filter is reset', () => {
    const chosen = { edgeId: 'a-b', source: 'a', target: 'b' }
    store().chooseConnection(chosen)
    store().resetFilter()
    expect(store().chosen).toEqual(chosen)
  })

  it('turns every kind on again when reset', () => {
    store().toggleKind('calls')
    store().toggleKind('inheritance')
    store().resetFilter()
    expect(store().filter.kinds).toEqual({ calls: true, imports: true, inheritance: true })
  })
})

describe('useEdgeFilterStore path and test files', () => {
  beforeEach(() => store().resetFilter())

  it('starts with no path, and test files shown', () => {
    expect(store().filter).toMatchObject({ path: '', hideTests: false })
  })

  it('keeps the path and the switch for test files apart from the kinds', () => {
    store().toggleKind('calls')
    store().setPath('packages/api')
    store().toggleHideTests()
    expect(store().filter).toMatchObject({ path: 'packages/api', hideTests: true })
    expect(store().filter.kinds.calls).toBe(false)
    store().setPath('')
    expect(store().filter).toMatchObject({ path: '', hideTests: true })
    store().resetFilter()
    expect(store().filter).toMatchObject({ path: '', hideTests: false })
  })

  it('hides uncertain calls only when asked, until the filter is cleared', () => {
    expect(store().filter.hideUncertain).toBe(false)
    store().toggleHideUncertain()
    expect(store().filter.hideUncertain).toBe(true)
    expect(isDefaultFilter(store().filter)).toBe(false)
    store().resetFilter()
    expect(store().filter.hideUncertain).toBe(false)
  })

  it('takes a path of spaces only for no filter', () => {
    store().setPath('   ')
    expect(isDefaultFilter(store().filter)).toBe(true)
  })
})

describe('useEdgeFilterStore direction', () => {
  beforeEach(() => store().resetFilter())

  it('starts with both, is a filter while it is not, and is reset', () => {
    expect(store().filter.direction).toBe('both')
    store().setDirection('in')
    expect(store().filter.direction).toBe('in')
    expect(isDefaultFilter(store().filter)).toBe(false)
    store().resetFilter()
    expect(store().filter.direction).toBe('both')
  })
})
