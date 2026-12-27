import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { readCoverage, parseLcov } from './lcov-reader'

let root: string

function write(rel: string, content = ''): string {
  const full = path.join(root, rel)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, content)
  return full
}

function lcov(entries: Record<string, [found: number, hit: number]>): string {
  return Object.entries(entries)
    .map(([file, [lf, lh]]) => `TN:\nSF:${file}\nDA:1,1\nLF:${lf}\nLH:${lh}\nend_of_record`)
    .join('\n')
}

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lcov-')))
})
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true })
})

describe('parseLcov', () => {
  it('reads the line coverage of each file as a percentage', () => {
    const parsed = parseLcov(lcov({ 'src/a.ts': [10, 5], 'src/b.ts': [4, 4] }))
    expect(parsed).toEqual([
      { file: 'src/a.ts', percent: 50 },
      { file: 'src/b.ts', percent: 100 },
    ])
  })

  it('counts DA lines when LF and LH are missing', () => {
    const parsed = parseLcov('SF:a.ts\nDA:1,3\nDA:2,0\nDA:3,1\nDA:4,0\nend_of_record')
    expect(parsed).toEqual([{ file: 'a.ts', percent: 50 }])
  })

  it('skips files with no instrumented lines: they have no coverage data', () => {
    expect(parseLcov(lcov({ 'a.ts': [0, 0] }))).toEqual([])
  })

  it('ignores garbage', () => {
    expect(parseLcov('not a report\n\u0000\u0001')).toEqual([])
  })
})

describe('readCoverage', () => {
  it('reads coverage/lcov.info at the root, for relative paths', async () => {
    const a = write('src/a.ts')
    write('coverage/lcov.info', lcov({ 'src/a.ts': [10, 7] }))

    const result = await readCoverage(root, [a])

    expect(result?.get(a)).toBe(70)
  })

  it('reads a report in each package of a monorepo, relative to that package', async () => {
    const a = write('packages/one/src/a.ts')
    const b = write('packages/two/src/b.ts')
    write('packages/one/coverage/lcov.info', lcov({ 'src/a.ts': [10, 10] }))
    write('packages/two/coverage/lcov.info', lcov({ 'src/b.ts': [10, 2] }))

    const result = await readCoverage(root, [a, b])

    expect(result?.get(a)).toBe(100)
    expect(result?.get(b)).toBe(20)
  })

  it('maps absolute paths from another machine by their tail', async () => {
    const a = write('src/deep/a.ts')
    write('coverage/lcov.info', lcov({ '/home/runner/work/app/app/src/deep/a.ts': [4, 3] }))

    const result = await readCoverage(root, [a])

    expect(result?.get(a)).toBe(75)
  })

  it('never maps a path to a file that is not in the scanned list', async () => {
    const a = write('src/a.ts')
    write('coverage/lcov.info', lcov({ '../../etc/passwd': [4, 4], '/etc/passwd': [4, 4] }))

    expect(await readCoverage(root, [a])).toBeNull()
  })

  it('refuses to guess when two files fit a path equally well', async () => {
    const a = write('one/index.ts')
    const b = write('two/index.ts')
    write('coverage/lcov.info', lcov({ '/ci/index.ts': [4, 4] }))

    expect(await readCoverage(root, [a, b])).toBeNull()
  })

  it('returns nothing without a report: no report is no data, not 0%', async () => {
    const a = write('src/a.ts')
    expect(await readCoverage(root, [a])).toBeNull()
  })

  it('does not follow a symlinked report', async () => {
    const a = write('src/a.ts')
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'outside-'))
    try {
      fs.writeFileSync(path.join(outside, 'lcov.info'), lcov({ 'src/a.ts': [4, 4] }))
      fs.mkdirSync(path.join(root, 'coverage'))
      fs.symlinkSync(path.join(outside, 'lcov.info'), path.join(root, 'coverage', 'lcov.info'))

      expect(await readCoverage(root, [a])).toBeNull()
    } finally {
      fs.rmSync(outside, { recursive: true, force: true })
    }
  })

  it('does not look inside node_modules', async () => {
    const a = write('src/a.ts')
    write('node_modules/pkg/coverage/lcov.info', lcov({ 'src/a.ts': [4, 4] }))
    expect(await readCoverage(root, [a])).toBeNull()
  })

  it('skips a report that is too large', async () => {
    const a = write('src/a.ts')
    write('coverage/lcov.info', lcov({ 'src/a.ts': [4, 4] }))
    expect(await readCoverage(root, [a], { maxReportBytes: 10 })).toBeNull()
  })
})
