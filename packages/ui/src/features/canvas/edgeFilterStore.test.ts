import { beforeEach, describe, expect, it } from 'vitest'
import { useEdgeFilterStore } from './edgeFilterStore'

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
