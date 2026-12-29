import { describe, it, expect } from 'vitest'
import {
  LEVEL_COLOR,
  complexityLevel,
  locLevel,
  readFileMetrics,
  shortError,
  truncatePath,
} from './fileMetricsUtils'
import type { IVMNode } from '../../../shared/types'

const file = (metadata: Record<string, unknown>): IVMNode =>
  ({
    id: 'f',
    type: 'file',
    lod: 1,
    position: { x: 0, y: 0, z: 0 },
    metadata: { label: 'f.ts', path: 'f.ts', ...metadata },
  }) as IVMNode

const channel = (value: number): number => {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16)))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string): number => {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

describe('levels', () => {
  it('locLevel changes at 200 and 500', () => {
    expect([0, 199, 200, 499, 500, 9000].map(locLevel)).toEqual([
      'low',
      'low',
      'medium',
      'medium',
      'high',
      'high',
    ])
  })

  it('complexityLevel changes at 5 and 10', () => {
    expect([1, 4, 5, 9, 10, 40].map(complexityLevel)).toEqual([
      'low',
      'low',
      'medium',
      'medium',
      'high',
      'high',
    ])
  })

  it('uses the three colours of the story', () => {
    expect(LEVEL_COLOR).toEqual({ low: '#4ade80', medium: '#fbbf24', high: '#f87171' })
  })

  it('every colour reads on the panel background (4.5:1)', () => {
    // The panel is rgba(26, 31, 46, 0.95) over the 3D view; #1a1f2e is the colour at full opacity
    // and black is the worst case below it (the colours are all lighter than the panel)
    for (const color of Object.values(LEVEL_COLOR)) {
      expect(contrast(color, '#1a1f2e')).toBeGreaterThanOrEqual(4.5)
      expect(contrast(color, '#000000')).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('truncatePath', () => {
  it('keeps a short path and a path of exactly 50', () => {
    expect(truncatePath('src/a.ts')).toBe('src/a.ts')
    const fifty = `${'a/'.repeat(24)}ab`
    expect(fifty).toHaveLength(50)
    expect(truncatePath(fifty)).toBe(fifty)
  })

  it('cuts a long path from the left, at a slash, within 50', () => {
    const long =
      '/Users/someone/projects/diagram_builder/packages/ui/src/features/canvas/NodeDetails.tsx'
    const out = truncatePath(long)
    expect(out.startsWith('…/')).toBe(true)
    expect(out.length).toBeLessThanOrEqual(50)
    expect(long.endsWith(out.slice(1))).toBe(true)
    expect(out).toBe('…/packages/ui/src/features/canvas/NodeDetails.tsx')
  })

  it('cuts inside a long name when there is no slash to cut at', () => {
    const out = truncatePath(`${'x'.repeat(80)}.ts`)
    expect(out).toHaveLength(50)
    expect(out.startsWith('…')).toBe(true)
    expect(out.endsWith('x.ts')).toBe(true)
  })

  it('stays within 50 when the only slash is the last character', () => {
    expect(truncatePath(`${'y'.repeat(70)}/`).length).toBeLessThanOrEqual(50)
  })
})

describe('shortError', () => {
  it('keeps a short text and cuts a long one', () => {
    expect(shortError('boom')).toBe('boom')
    const out = shortError('e'.repeat(5000))
    expect(out.length).toBeLessThanOrEqual(300)
    expect(out.endsWith('…')).toBe(true)
  })
})

describe('readFileMetrics', () => {
  const full = {
    loc: 120,
    classCount: 2,
    functionCount: 5,
    averageComplexity: 3,
    maxComplexity: 7,
    maxNestingDepth: 4,
  }

  it('reads a full metrics object and the path', () => {
    const read = readFileMetrics(file({ path: '/a/b.ts', properties: { metrics: full } }))
    expect(read).toEqual({
      path: '/a/b.ts',
      loc: 120,
      classCount: 2,
      functionCount: 5,
      averageComplexity: 3,
      maxComplexity: 7,
      parseError: undefined,
      complete: true,
    })
    expect(read.parseError).toBeUndefined()
  })

  it('without metrics falls back to metadata.loc and metadata.complexity', () => {
    const read = readFileMetrics(file({ loc: 80, complexity: 6 }))
    expect(read).toMatchObject({ loc: 80, maxComplexity: 6, complete: false })
    expect(read.classCount).toBeUndefined()
    expect(read.averageComplexity).toBeUndefined()
  })

  it('ignores values of the wrong type, NaN, Infinity and negatives', () => {
    const read = readFileMetrics(
      file({
        loc: '80',
        complexity: Number.NaN,
        path: 42,
        properties: {
          metrics: { loc: -1, classCount: '2', functionCount: Infinity, averageComplexity: null },
        },
      })
    )
    expect(read.loc).toBeUndefined()
    expect(read.maxComplexity).toBeUndefined()
    expect(read.classCount).toBeUndefined()
    expect(read.functionCount).toBeUndefined()
    expect(read.averageComplexity).toBeUndefined()
    expect(read.path).toBeUndefined()
    expect(read.complete).toBe(false)
  })

  it.each([['text'], [5], [null], [[1, 2]], [true]])(
    'ignores metrics and properties of the wrong shape (%j)',
    (bad) => {
      expect(() => readFileMetrics(file({ properties: { metrics: bad } }))).not.toThrow()
      expect(() => readFileMetrics(file({ properties: bad }))).not.toThrow()
      expect(readFileMetrics(file({ properties: { metrics: bad } })).complete).toBe(false)
    }
  )

  it('with a parseError keeps only LOC of metadata, no counts or complexity', () => {
    const read = readFileMetrics(
      file({
        loc: 30,
        complexity: 1,
        properties: { metrics: { ...full, loc: 0, maxComplexity: 1 }, parseError: 'bad token' },
      })
    )
    expect(read.parseError).toBe('bad token')
    expect(read.loc).toBe(30)
    expect(read.classCount).toBeUndefined()
    expect(read.averageComplexity).toBeUndefined()
    expect(read.maxComplexity).toBeUndefined()
  })

  it('ignores an empty or non-string parseError', () => {
    expect(readFileMetrics(file({ properties: { parseError: '' } })).parseError).toBeUndefined()
    expect(readFileMetrics(file({ properties: { parseError: 7 } })).parseError).toBeUndefined()
  })
})
