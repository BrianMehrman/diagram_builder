/**
 * UndergroundPipes Utility Tests (Story 11-8)
 *
 * Tests cover the pure routing and styling utilities used by the component.
 * R3F rendering is not tested here (no jsdom dependency).
 */

import { describe, it, expect } from 'vitest'
import {
  calculatePipeRoute,
  getPipeDepth,
  getPipeSegments,
  PIPE_COLORS,
  PIPE_DEFAULT_COLOR,
  PIPE_WIDTH,
  PIPE_DEFAULT_WIDTH,
  SHORT_PIPE_THRESHOLD,
  SHORT_PIPE_DEPTH,
  LONG_PIPE_DEPTH,
} from '../views/cityViewUtils'

const src = { x: 0, y: 0, z: 0 }
const nearTarget = { x: 5, y: 0, z: 0 } // distance = 5 < threshold
const farTarget = { x: 20, y: 0, z: 0 } // distance = 20 > threshold

describe('calculatePipeRoute', () => {
  it('returns first and last waypoints at y=0 (ground surface)', () => {
    const route = calculatePipeRoute(src, nearTarget, SHORT_PIPE_DEPTH)
    expect(route[0]!.y).toBe(0)
    expect(route[route.length - 1]!.y).toBe(0)
  })

  it('all interior waypoints are below y=0 (underground)', () => {
    const route = calculatePipeRoute(src, nearTarget, SHORT_PIPE_DEPTH)
    const interior = route.slice(1, -1)
    for (const pt of interior) {
      expect(pt.y).toBeLessThan(0)
    }
  })

  it('connects source XZ to target XZ', () => {
    const route = calculatePipeRoute(src, { x: 10, y: 0, z: 5 }, SHORT_PIPE_DEPTH)
    expect(route[0]!.x).toBe(0)
    expect(route[0]!.z).toBe(0)
    expect(route[route.length - 1]!.x).toBe(10)
    expect(route[route.length - 1]!.z).toBe(5)
  })

  it('deepest point reaches -pipeDepth', () => {
    const depth = 3
    const route = calculatePipeRoute(src, nearTarget, depth)
    const minY = Math.min(...route.map((p) => p.y))
    expect(minY).toBe(-depth)
  })

  it('has correct shape: drop → horizontal → rise', () => {
    const route = calculatePipeRoute(src, nearTarget, SHORT_PIPE_DEPTH)
    // First segment descends
    expect(route[1]!.y).toBeLessThan(route[0]!.y)
    // Last segment ascends
    expect(route[route.length - 1]!.y).toBeGreaterThan(route[route.length - 2]!.y)
    // Middle waypoints share the same depth
    const deepPts = route.slice(1, -1)
    const depths = deepPts.map((p) => p.y)
    const uniqueDepths = new Set(depths)
    expect(uniqueDepths.size).toBe(1) // all at same depth
  })

  it('places midpoint at XZ midpoint between source and target', () => {
    const route = calculatePipeRoute({ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 6 }, 2)
    const mid = route[2]!
    expect(mid.x).toBe(5)
    expect(mid.z).toBe(3)
  })
})

describe('getPipeDepth', () => {
  it('returns SHORT_PIPE_DEPTH for distance less than threshold', () => {
    const depth = getPipeDepth({ x: 0, z: 0 }, { x: SHORT_PIPE_THRESHOLD - 1, z: 0 })
    expect(depth).toBe(SHORT_PIPE_DEPTH)
  })

  it('returns LONG_PIPE_DEPTH for distance greater than threshold', () => {
    const depth = getPipeDepth({ x: 0, z: 0 }, { x: SHORT_PIPE_THRESHOLD + 1, z: 0 })
    expect(depth).toBe(LONG_PIPE_DEPTH)
  })

  it('short-distance pipe is shallower than long-distance pipe', () => {
    const short = getPipeDepth({ x: 0, z: 0 }, { x: 5, z: 0 })
    const long = getPipeDepth({ x: 0, z: 0 }, { x: 50, z: 0 })
    expect(short).toBeLessThan(long)
  })

  it('works with diagonal distance', () => {
    // distance = sqrt(10^2 + 10^2) ≈ 14.14 < SHORT_PIPE_THRESHOLD (15)
    const depth = getPipeDepth({ x: 0, z: 0 }, { x: 10, z: 10 })
    expect(depth).toBe(SHORT_PIPE_DEPTH)
  })
})

describe('getPipeSegments', () => {
  const segments = getPipeSegments(src, farTarget)

  it('gives connected pieces from the source to the target', () => {
    expect(segments.length % 2).toBe(0)
    expect(segments[0]).toEqual([src.x, 0, src.z])
    expect(segments[segments.length - 1]).toEqual([farTarget.x, 0, farTarget.z])
    for (let i = 1; i < segments.length - 1; i += 2) expect(segments[i]).toEqual(segments[i + 1])
  })

  it('runs at the depth of the pipe', () => {
    expect(Math.min(...segments.map(([, y]) => y))).toBe(-LONG_PIPE_DEPTH)
  })

  it('never goes past its ends', () => {
    for (const [x] of segments) {
      expect(x).toBeGreaterThanOrEqual(src.x)
      expect(x).toBeLessThanOrEqual(farTarget.x)
    }
  })

  it('has numbers only, also when both ends are at the same place', () => {
    expect(getPipeSegments(src, src).flat().every(Number.isFinite)).toBe(true)
  })
})

describe('PIPE_COLORS', () => {
  it('imports and depends_on share the same color', () => {
    expect(PIPE_COLORS['imports']).toBe(PIPE_COLORS['depends_on'])
  })

  it('extends and inherits share the same color', () => {
    expect(PIPE_COLORS['extends']).toBe(PIPE_COLORS['inherits'])
  })

  it('extends color differs from imports color', () => {
    expect(PIPE_COLORS['extends']).not.toBe(PIPE_COLORS['imports'])
  })

  it('implements color differs from imports and extends', () => {
    expect(PIPE_COLORS['implements']).not.toBe(PIPE_COLORS['imports'])
    expect(PIPE_COLORS['implements']).not.toBe(PIPE_COLORS['extends'])
  })

  it('all colors are valid hex strings', () => {
    for (const color of Object.values(PIPE_COLORS)) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/i)
    }
  })

  it('PIPE_DEFAULT_COLOR is a valid hex string', () => {
    expect(PIPE_DEFAULT_COLOR).toMatch(/^#[0-9a-f]{6}$/i)
  })
})

describe('arrowhead direction (last-segment tangent)', () => {
  it('last two route points produce a non-zero tangent vector', () => {
    const route = calculatePipeRoute(src, farTarget, LONG_PIPE_DEPTH)
    const lastPt = route[route.length - 1]!
    const prevPt = route[route.length - 2]!
    const dx = lastPt.x - prevPt.x
    const dy = lastPt.y - prevPt.y
    const dz = lastPt.z - prevPt.z
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
    expect(length).toBeGreaterThan(0)
  })

  it('last route point is at y=0 (surface exit for arrowhead placement)', () => {
    const route = calculatePipeRoute(src, farTarget, LONG_PIPE_DEPTH)
    expect(route[route.length - 1]!.y).toBe(0)
  })

  it('second-to-last route point is below surface (tangent points upward at exit)', () => {
    const route = calculatePipeRoute(src, farTarget, LONG_PIPE_DEPTH)
    expect(route[route.length - 2]!.y).toBeLessThan(0)
  })
})

describe('PIPE_WIDTH', () => {
  it('inheritance pipes (extends/inherits) are thicker than import pipes', () => {
    expect(PIPE_WIDTH['extends']!).toBeGreaterThan(PIPE_WIDTH['imports']!)
    expect(PIPE_WIDTH['inherits']!).toBeGreaterThan(PIPE_WIDTH['imports']!)
  })

  it('implements pipe is thicker than imports but thinner than extends', () => {
    expect(PIPE_WIDTH['implements']!).toBeGreaterThan(PIPE_WIDTH['imports']!)
    expect(PIPE_WIDTH['implements']!).toBeLessThan(PIPE_WIDTH['extends']!)
  })

  it('all widths are positive numbers', () => {
    for (const r of Object.values(PIPE_WIDTH)) {
      expect(r).toBeGreaterThan(0)
    }
  })

  it('PIPE_DEFAULT_WIDTH is positive', () => {
    expect(PIPE_DEFAULT_WIDTH).toBeGreaterThan(0)
  })
})
