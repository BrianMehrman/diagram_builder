import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { REPLACEMENT_CHARACTER, toRenderableLabel } from './labelFont'
import { LABEL_FONT_RANGES } from './labelFontCoverage'

/** Every code point the font has a glyph for, from its cmap table (formats 4 and 12) */
function readCoverage(file: Buffer): Array<[number, number]> {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength)
  let cmap = 0
  for (let i = 0; i < view.getUint16(4); i++) {
    const record = 12 + i * 16
    if (file.toString('latin1', record, record + 4) === 'cmap') cmap = view.getUint32(record + 8)
  }
  const points = new Set<number>()
  for (let i = 0; i < view.getUint16(cmap + 2); i++) {
    const table = cmap + view.getUint32(cmap + 4 + i * 8 + 4)
    const format = view.getUint16(table)
    if (format === 4) {
      const segmentBytes = view.getUint16(table + 6)
      const ends = table + 14
      const starts = ends + segmentBytes + 2
      const deltas = starts + segmentBytes
      const offsets = deltas + segmentBytes
      for (let s = 0; s < segmentBytes / 2; s++) {
        const end = view.getUint16(ends + s * 2)
        const start = view.getUint16(starts + s * 2)
        const offset = view.getUint16(offsets + s * 2)
        const delta = view.getInt16(deltas + s * 2)
        for (let c = start; c <= end && c !== 0xffff; c++) {
          const glyph =
            offset === 0
              ? (c + delta) & 0xffff
              : (() => {
                  const raw = view.getUint16(offsets + s * 2 + offset + (c - start) * 2)
                  return raw === 0 ? 0 : (raw + delta) & 0xffff
                })()
          if (glyph) points.add(c)
        }
      }
    } else if (format === 12) {
      for (let g = 0; g < view.getUint32(table + 12); g++) {
        const group = table + 16 + g * 12
        if (view.getUint32(group + 8) === 0) continue
        for (let c = view.getUint32(group); c <= view.getUint32(group + 4); c++) points.add(c)
      }
    }
  }
  const ranges: Array<[number, number]> = []
  for (const point of [...points].sort((a, b) => a - b)) {
    const last = ranges[ranges.length - 1]
    if (last && last[1] === point - 1) last[1] = point
    else ranges.push([point, point])
  }
  return ranges
}

describe('label font', () => {
  it('has the coverage table of the font file', () => {
    const font = readFileSync(join(process.cwd(), 'public/fonts/noto-sans/NotoSans-Regular.ttf'))
    const actual = readCoverage(font)
    const hex = (n: number) => `0x${n.toString(16)}`
    expect(
      LABEL_FONT_RANGES.map(([a, b]) => [a, b]),
      `Update labelFontCoverage.ts to:\n${actual.map(([a, b]) => `  [${hex(a)}, ${hex(b)}],`).join('\n')}`
    ).toEqual(actual)
  })

  it('has a glyph for the replacement character', () => {
    expect(toRenderableLabel(REPLACEMENT_CHARACTER)).toBe(REPLACEMENT_CHARACTER)
  })

  it('keeps names the font can draw', () => {
    for (const name of ['UserService.ts', 'café', 'Łódź', 'Привет', 'Ελληνικά', 'a b\tc\nd', '']) {
      expect(toRenderableLabel(name)).toBe(name)
    }
  })

  it('replaces characters the font cannot draw, one for each', () => {
    expect(toRenderableLabel('日本語')).toBe('\uFFFD\uFFFD\uFFFD')
    expect(toRenderableLabel('user-ユーザー.ts')).toBe('user-\uFFFD\uFFFD\uFFFD\uFFFD.ts')
    // An emoji is one character outside the BMP, not two halves
    expect(toRenderableLabel('🏙️x')).toBe('\uFFFD\uFFFDx')
  })
})
