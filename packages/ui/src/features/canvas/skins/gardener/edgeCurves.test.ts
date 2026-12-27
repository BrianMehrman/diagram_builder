import { describe, expect, it } from 'vitest'
import { getPipeDepth } from '../../views/pipeUtils'
import { edgeRandom, growRoot, growVine } from './edgeCurves'

const A = { x: 0, y: 5, z: 0 }
const B = { x: 30, y: 3, z: 10 }
const random = (target = 'function:/tmp/x/b.ts:b', root = '/tmp/x') =>
  edgeRandom('calls', `function:${root}/a.ts:a`, target, root)

/** Curves end within a rounding error of their last point */
const expectAt = (point: number[] | undefined, expected: number[]) =>
  expected.forEach((value, i) => expect(point?.[i]).toBeCloseTo(value))

describe('edgeRandom', () => {
  it('is the same for the same edge in another import folder', () => {
    expect(random()()).toBe(random('function:/tmp/y/b.ts:b', '/tmp/y')())
    expect(random()()).not.toBe(random('function:/tmp/x/c.ts:c')())
  })
})

describe('growVine', () => {
  it('goes from the top of one plant to the top of the other', () => {
    const { pieces, bud } = growVine(A, B, false, random())
    expect(pieces[0]).toEqual([A.x, A.y, A.z])
    expectAt(pieces.at(-1), [B.x, B.y, B.z])
    expectAt(bud.position, [B.x, B.y, B.z])
    expect(bud.direction[1]).toBeLessThan(0)
    for (let i = 1; i < pieces.length - 1; i += 2) expect(pieces[i]).toEqual(pieces[i + 1])
  })

  it('winds in the same way for the same edge only', () => {
    expect(growVine(A, B, false, random())).toEqual(growVine(A, B, false, random()))
    expect(growVine(A, B, false, random())).not.toEqual(
      growVine(A, B, false, random('function:/tmp/x/c.ts:c'))
    )
    const besideTheLine = growVine(A, B, false, random()).pieces.map(([x, , z]) =>
      Math.abs(x * B.z - z * B.x)
    )
    expect(Math.max(...besideTheLine)).toBeGreaterThan(5)
  })

  it('has knots and gaps only when it is knotted', () => {
    const plain = growVine(A, B, false, random())
    const knotted = growVine(A, B, true, random())
    expect(plain.knots).toHaveLength(0)
    expect(knotted.knots.length).toBeGreaterThan(3)
    expect(knotted.pieces).toHaveLength(plain.pieces.length - 2 * knotted.knots.length)
  })
})

describe('growRoot', () => {
  it('goes from file to file, as deep as a pipe, and never above the ground', () => {
    const root = growRoot(A, B, random())
    expect(root[0]).toEqual([A.x, 0, A.z])
    expectAt(root.at(-1), [B.x, 0, B.z])
    const heights = root.map(([, y]) => y)
    expect(Math.max(...heights)).toBeLessThanOrEqual(0)
    expect(Math.min(...heights)).toBeLessThanOrEqual(-getPipeDepth(A, B) + 0.05)
    expect(Math.min(...heights)).toBeGreaterThan(-getPipeDepth(A, B) - 0.5)
  })

  it('has numbers only, also when both ends are at the same place', () => {
    const { pieces, bud, leaves } = growVine(A, A, false, random())
    const parts = [...leaves, bud].flatMap(({ position, direction }) => [position, direction])
    expect([...growRoot(A, A, random()), ...pieces, ...parts].flat().every(Number.isFinite)).toBe(
      true
    )
  })
})
