import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useMembrane } from './membraneStore'

const state = () => useMembrane.getState()
const fade = (wall: number, interior = 1 - wall) => ({ wall, interior })

describe('membrane store', () => {
  beforeEach(() => state().clear())

  it('starts without any structure near', () => {
    expect(state().shown.size).toBe(0)
    expect(state().fades.size).toBe(0)
  })

  it('keeps the same set of shown structures while only the fade changes', () => {
    state().update(new Map([['a', fade(1)]]))
    const shown = state().shown
    state().update(new Map([['a', fade(0.5)]]))
    expect(state().shown).toBe(shown)
    expect(state().fades.get('a')).toEqual(fade(0.5))
  })

  it('makes a new set when a structure comes or goes', () => {
    state().update(new Map([['a', fade(1)]]))
    const shown = state().shown
    state().update(new Map([['b', fade(1)]]))
    expect(state().shown).not.toBe(shown)
    expect([...state().shown]).toEqual(['b'])
  })

  it('tells a building only when its own fade changes', () => {
    const own = vi.fn()
    const other = vi.fn()
    state().update(
      new Map([
        ['a', fade(1)],
        ['b', fade(1)],
      ])
    )
    const stopA = useMembrane.subscribe((s, previous) => {
      if (s.fades.get('a') !== previous.fades.get('a')) own()
    })
    const stopB = useMembrane.subscribe((s, previous) => {
      if (s.fades.get('b') !== previous.fades.get('b')) other()
    })
    state().update(
      new Map([
        ['a', fade(0.5)],
        ['b', state().fades.get('b')!],
      ])
    )
    stopA()
    stopB()
    expect(own).toHaveBeenCalledTimes(1)
    expect(other).not.toHaveBeenCalled()
  })

  it('clears everything', () => {
    state().update(new Map([['a', fade(0.2)]]))
    state().clear()
    expect(state().fades.size).toBe(0)
    expect(state().shown.size).toBe(0)
  })
})
