import path from 'path'
import { logger } from '../logger'
import { getParserConfig } from '../config'
import { readChurn } from '../repository/git-history'
import { readCoverage } from '../coverage/lcov-reader'
import type { DependencyGraph } from './dependency-graph'

export interface IndicatorDataSummary {
  /** Whether change history was usable */
  churn: boolean
  /** Whether any coverage report matched a scanned file */
  coverage: boolean
  churnMs: number
  coverageMs: number
}

/**
 * Adds change counts (`changeCount`) and test coverage (`testCoverage`, 0-100) to the nodes
 * of every scanned file, from Git history and lcov reports found under `root`.
 *
 * The values belong to the file, so the classes, functions and methods inside it carry the
 * file's value. Nothing is added when the data does not exist: a missing value means
 * "unknown", and a file with unchanged history gets a `changeCount` of 0.
 *
 * Never throws: an import must not fail because history or coverage could not be read.
 */
export async function addIndicatorData(
  graph: DependencyGraph,
  root: string,
  files: string[]
): Promise<IndicatorDataSummary> {
  const config = getParserConfig()
  const timed = async <T>(work: Promise<T>): Promise<[T, number]> => {
    const start = Date.now()
    const result = await work
    return [result, Date.now() - start]
  }

  const [[churn, churnMs], [coverage, coverageMs]] = await Promise.all([
    timed(
      readChurn(root, {
        windowDays: config.HISTORY_WINDOW_DAYS,
        maxCommits: config.HISTORY_MAX_COMMITS,
        timeoutMs: config.HISTORY_TIMEOUT_MS,
      }).catch(() => null)
    ),
    timed(readCoverage(root, files).catch(() => null)),
  ])

  if (churn || coverage) {
    const known = new Set(files)
    const changeCounts = new Map<string, number>()
    if (churn) {
      for (const file of files) changeCounts.set(file, 0)
      for (const [relative, count] of churn.counts) {
        const absolute = path.join(root, relative)
        if (known.has(absolute)) changeCounts.set(absolute, count)
      }
    }

    for (const node of graph.getNodes()) {
      const changeCount = changeCounts.get(node.path)
      if (changeCount !== undefined) node.metadata.changeCount = changeCount
      const testCoverage = coverage?.get(node.path)
      if (testCoverage !== undefined) node.metadata.testCoverage = testCoverage
    }
  }

  logger.info('Indicator data read', {
    category: 'parser',
    churn: churn ? { commits: churn.commits, files: churn.counts.size } : null,
    coverageFiles: coverage?.size ?? 0,
    churnMs,
    coverageMs,
  })

  return { churn: churn !== null, coverage: coverage !== null, churnMs, coverageMs }
}
