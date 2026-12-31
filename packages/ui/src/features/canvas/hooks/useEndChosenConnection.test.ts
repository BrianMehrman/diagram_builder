// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useEndChosenConnection } from './useEndChosenConnection'
import { useFocusEscape } from './useFocusEscape'
import { useCanvasStore } from '../store'
import { useEdgeFilterStore } from '../edgeFilterStore'

const store = () => useCanvasStore.getState()
const chosen = () => useEdgeFilterStore.getState().chosen
const connection = { edgeId: 'a--calls--b', source: 'a', target: 'b' }

/** What the search does: select the source, then choose */
function choose(next = connection) {
  act(() => {
    store().selectNode(next.source)
    useEdgeFilterStore.getState().chooseConnection(next)
  })
}

const select = (id: string | null) => act(() => store().selectNode(id))

beforeEach(() => {
  store().reset()
  useEdgeFilterStore.getState().resetFilter()
  useEdgeFilterStore.getState().chooseConnection(null)
})

describe('useEndChosenConnection', () => {
  it('keeps the choice when the flight arrives and selects the source again', () => {
    renderHook(() => useEndChosenConnection())
    choose()

    select('a')
    act(() => store().setLodLevel(4))

    expect(chosen()).toEqual(connection)
  })

  it.each([null, 'b', 'other'])('ends the choice when the selection becomes %s', (id) => {
    renderHook(() => useEndChosenConnection())
    choose()

    select(id)

    expect(chosen()).toBeNull()
  })

  it('does not bring the choice back when the source is selected again', () => {
    renderHook(() => useEndChosenConnection())
    choose()
    select(null)

    select('a')

    expect(chosen()).toBeNull()
  })

  it('keeps the next choice, with the same source or another one', () => {
    renderHook(() => useEndChosenConnection())
    choose()

    const sameSource = { edgeId: 'a--calls--c', source: 'a', target: 'c' }
    choose(sameSource)
    expect(chosen()).toEqual(sameSource)

    const otherSource = { edgeId: 'b--calls--c', source: 'b', target: 'c' }
    choose(otherSource)
    expect(chosen()).toEqual(otherSource)
  })

  it('ends a choice whose source is no longer selected when it starts to listen', () => {
    choose()
    select(null)

    renderHook(() => useEndChosenConnection())

    expect(chosen()).toBeNull()
  })

  it('ends the choice when the city goes away', () => {
    const { unmount } = renderHook(() => useEndChosenConnection())
    choose()

    unmount()

    expect(chosen()).toBeNull()
  })

  it('ends the choice on Escape', () => {
    renderHook(() => {
      useFocusEscape()
      useEndChosenConnection()
    })
    choose()

    act(() => void document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))

    expect(chosen()).toBeNull()
  })
})
