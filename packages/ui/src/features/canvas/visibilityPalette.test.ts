import { describe, expect, it } from 'vitest'
import { getVisibilityHex, VISIBILITY_HEX, type VisibilityKey } from './visibilityPalette'

describe('VISIBILITY_HEX', () => {
  it('has the six keys with their colours', () => {
    expect(VISIBILITY_HEX).toEqual({
      public: '#60a5fa',
      protected: '#f59e0b',
      private: '#6b7280',
      constructor: '#34d399',
      static: '#a78bfa',
      unknown: '#6b7280',
    })
  })
})

describe('getVisibilityHex', () => {
  it.each(Object.keys(VISIBILITY_HEX) as VisibilityKey[])('gives the hex of %s', (key) => {
    expect(getVisibilityHex(key)).toBe(VISIBILITY_HEX[key])
  })

  it.each([undefined, '', 'friend', 'toString', '__proto__', 'hasOwnProperty', 'valueOf'])(
    'gives the unknown hex for %s',
    (visibility) => {
      expect(getVisibilityHex(visibility)).toBe(VISIBILITY_HEX.unknown)
    }
  )
})
