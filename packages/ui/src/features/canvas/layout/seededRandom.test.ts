import { describe, expect, it } from 'vitest'
import { seededRandom } from './seededRandom'

const take = (key: string, count: number) => {
  const next = seededRandom(key)
  return Array.from({ length: count }, next)
}

describe('seededRandom', () => {
  it('gives the same numbers for the same key', () => {
    expect(take('class:src/a.ts:A', 20)).toEqual(take('class:src/a.ts:A', 20))
  })

  it('gives other numbers for another key', () => {
    expect(take('class:src/a.ts:A', 3)).not.toEqual(take('class:src/a.ts:B', 3))
  })

  it.each(['', 'a', 'class:src/a.ts:A'])('spreads its numbers over 0 to 1 for "%s"', (key) => {
    const numbers = take(key, 2000)
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...numbers)).toBeLessThan(1)
    const mean = numbers.reduce((sum, n) => sum + n, 0) / numbers.length
    expect(mean).toBeGreaterThan(0.45)
    expect(mean).toBeLessThan(0.55)
  })
})
