import fs from 'fs/promises'
import path from 'path'
import { logger } from '../logger'

export interface FileCoverage {
  /** The path as written in the report */
  file: string
  /** Share of instrumented lines that ran, 0-100, one decimal */
  percent: number
}

export interface CoverageOptions {
  /** Reports larger than this are skipped */
  maxReportBytes?: number
  /** How many folders deep to look for reports */
  maxDepth?: number
  /** At most this many reports are read */
  maxReports?: number
}

const REPORT_NAME = 'lcov.info'
const SKIPPED_FOLDERS = new Set(['node_modules', '.git'])
const DEFAULT_MAX_BYTES = 50 * 1024 * 1024
const DEFAULT_MAX_DEPTH = 5
const DEFAULT_MAX_REPORTS = 50

/** Reads the line coverage of each file from the text of an lcov report */
export function parseLcov(text: string): FileCoverage[] {
  const results: FileCoverage[] = []
  let file: string | undefined
  let found: number | undefined
  let hit: number | undefined
  let daFound = 0
  let daHit = 0

  const finish = (): void => {
    if (file !== undefined) {
      const total = found ?? daFound
      const covered = hit ?? daHit
      if (total > 0) {
        results.push({ file, percent: Math.round((covered / total) * 1000) / 10 })
      }
    }
    file = undefined
    found = undefined
    hit = undefined
    daFound = 0
    daHit = 0
  }

  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('SF:')) {
      finish()
      file = line.slice(3).trim()
    } else if (line.startsWith('LF:')) {
      found = Number.parseInt(line.slice(3), 10)
      if (Number.isNaN(found)) found = undefined
    } else if (line.startsWith('LH:')) {
      hit = Number.parseInt(line.slice(3), 10)
      if (Number.isNaN(hit)) hit = undefined
    } else if (line.startsWith('DA:')) {
      const count = Number.parseInt(line.slice(3).split(',')[1] ?? '', 10)
      if (!Number.isNaN(count)) {
        daFound++
        if (count > 0) daHit++
      }
    } else if (line.startsWith('end_of_record')) {
      finish()
    }
  }
  finish()
  return results
}

/**
 * Reads the lcov reports found under a folder and maps them to the scanned files.
 *
 * Returns `null` when no report gives coverage for any scanned file. A file without
 * an entry has no coverage data; it is not 0%.
 *
 * Reports are found by walking the folder (the scanner skips `coverage/`, so this does not
 * depend on it). Paths in a report are only ever mapped to files in `files`, so nothing
 * outside the folder can be read or named.
 */
export async function readCoverage(
  root: string,
  files: string[],
  options: CoverageOptions = {}
): Promise<Map<string, number> | null> {
  try {
    const reports = await findReports(root, options)
    if (reports.length === 0) return null

    const index = new FileIndex(root, files)
    const best = new Map<string, { percent: number; weight: number }>()
    for (const report of reports) {
      const text = await readReport(report, options.maxReportBytes ?? DEFAULT_MAX_BYTES)
      if (text === null) continue
      // Paths are relative to where the tests ran: the folder holding `coverage/`, or the report itself
      const base =
        path.basename(path.dirname(report)) === 'coverage'
          ? path.dirname(path.dirname(report))
          : path.dirname(report)
      for (const entry of parseLcov(text)) {
        const target = index.resolve(entry.file, base)
        if (!target) continue
        const weight = entry.percent
        const current = best.get(target)
        if (!current || weight > current.weight) {
          best.set(target, { percent: entry.percent, weight })
        }
      }
    }

    if (best.size === 0) return null
    return new Map([...best].map(([file, { percent }]) => [file, percent]))
  } catch (error) {
    // Missing coverage is a normal answer; an import must not fail because of it
    logger.warn('Could not read coverage reports', {
      category: 'parser',
      error: error instanceof Error ? error.message : String(error),
    })
    return null
  }
}

async function readReport(report: string, maxBytes: number): Promise<string | null> {
  const stat = await fs.lstat(report)
  if (!stat.isFile() || stat.size > maxBytes) return null
  return fs.readFile(report, 'utf-8')
}

async function findReports(root: string, options: CoverageOptions): Promise<string[]> {
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH
  const maxReports = options.maxReports ?? DEFAULT_MAX_REPORTS
  const reports: string[] = []

  async function walk(dir: string, depth: number): Promise<void> {
    if (reports.length >= maxReports) return
    const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
    // Symbolic links are neither followed nor read
    for (const entry of entries) {
      if (entry.isFile() && entry.name === REPORT_NAME) reports.push(path.join(dir, entry.name))
    }
    if (depth >= maxDepth) return
    for (const entry of entries) {
      if (entry.isDirectory() && !SKIPPED_FOLDERS.has(entry.name)) {
        await walk(path.join(dir, entry.name), depth + 1)
      }
    }
  }

  await walk(root, 0)
  return reports.sort((a, b) => a.length - b.length)
}

/** Finds the scanned file a report path names */
class FileIndex {
  private readonly known: Set<string>
  private readonly byName = new Map<string, { file: string; segments: string[] }[]>()

  constructor(root: string, files: string[]) {
    this.known = new Set(files)
    for (const file of files) {
      const segments = path.relative(root, file).split(path.sep)
      const name = segments[segments.length - 1] ?? ''
      const list = this.byName.get(name) ?? []
      list.push({ file, segments })
      this.byName.set(name, list)
    }
  }

  resolve(reported: string, base: string): string | null {
    const normalized = reported.replace(/\\/g, '/')
    if (!path.isAbsolute(normalized)) {
      const joined = path.resolve(base, normalized)
      if (this.known.has(joined)) return joined
    } else if (this.known.has(path.normalize(normalized))) {
      return path.normalize(normalized)
    }
    return this.byTail(normalized)
  }

  /** The scanned file whose path ends the reported one, if exactly one fits best */
  private byTail(reported: string): string | null {
    const segments = reported.split('/').filter((s) => s !== '' && s !== '.' && s !== '..')
    const candidates = this.byName.get(segments[segments.length - 1] ?? '') ?? []
    let bestLength = 0
    let winners: string[] = []
    for (const candidate of candidates) {
      let length = 0
      while (
        length < candidate.segments.length &&
        candidate.segments[candidate.segments.length - 1 - length] ===
          segments[segments.length - 1 - length]
      ) {
        length++
      }
      // The whole scanned path must be the tail of the reported one. A bare file name is too
      // little to go on when the report gives a longer path.
      if (length !== candidate.segments.length) continue
      if (length < 2 && segments.length > 1) continue
      if (length > bestLength) {
        bestLength = length
        winners = [candidate.file]
      } else if (length === bestLength) {
        winners.push(candidate.file)
      }
    }
    return winners.length === 1 ? (winners[0] ?? null) : null
  }
}
