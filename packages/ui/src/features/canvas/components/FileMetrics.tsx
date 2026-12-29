/**
 * FileMetrics
 *
 * The code metrics of a selected file for the detail panel: size and complexity, coloured by
 * level with the level also in words, and the path of the file. An older import has only the
 * line count and the maximum complexity; a file that could not be parsed shows its error.
 */

import { useId } from 'react'
import {
  LEVEL_COLOR,
  complexityLevel,
  locLevel,
  readFileMetrics,
  shortError,
  truncatePath,
} from './fileMetricsUtils'
import type { Level } from './fileMetricsUtils'
import type { IVMNode } from '../../../shared/types'

interface FileMetricsProps {
  node: IVMNode
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-gray-400 shrink-0">{term}</dt>
      <dd className="min-w-0 break-all text-right font-medium">{children}</dd>
    </div>
  )
}

/** A number in the colour of its level; the word of the level is shown and is the title */
function Levelled({ term, value, level }: { term: string; value: number; level: Level }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-gray-400 shrink-0">{term}</dt>
      <dd
        title={level}
        className="min-w-0 text-right font-medium"
        style={{ color: LEVEL_COLOR[level] }}
      >
        {value} <span className="text-xs">{level}</span>
      </dd>
    </div>
  )
}

export function FileMetrics({ node }: FileMetricsProps) {
  const headingId = useId()
  const data = readFileMetrics(node)
  const { loc, classCount, functionCount, averageComplexity, maxComplexity, path } = data
  const shortPath = path === undefined ? undefined : truncatePath(path)

  return (
    <div data-testid="file-metrics" role="group" aria-labelledby={headingId}>
      <div id={headingId} className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
        Metrics
      </div>
      <dl className="mt-1 space-y-1 text-sm text-gray-200">
        {loc !== undefined && <Levelled term="LOC" value={loc} level={locLevel(loc)} />}
        {classCount !== undefined && <Row term="Classes">{classCount}</Row>}
        {functionCount !== undefined && <Row term="Functions">{functionCount}</Row>}
        {averageComplexity !== undefined && (
          <Levelled
            term="Average complexity"
            value={averageComplexity}
            level={complexityLevel(averageComplexity)}
          />
        )}
        {maxComplexity !== undefined && <Row term="Max complexity">{maxComplexity}</Row>}
        {path !== undefined && shortPath !== undefined && (
          <div className="flex justify-between gap-3">
            <dt className="text-gray-400 shrink-0">Path</dt>
            <dd title={path} className="min-w-0 break-all text-right font-mono text-xs">
              {shortPath === path ? (
                path
              ) : (
                <>
                  <span aria-hidden="true">{shortPath}</span>
                  <span className="sr-only">{path}</span>
                </>
              )}
            </dd>
          </div>
        )}
      </dl>
      {data.parseError !== undefined ? (
        <div className="mt-1">
          <div className="text-sm font-medium text-red-300">Could not be parsed</div>
          <p className="mt-1 max-h-24 overflow-y-auto whitespace-pre-wrap break-words font-mono text-xs text-gray-300">
            {shortError(data.parseError)}
          </p>
        </div>
      ) : (
        !data.complete && (
          <div className="mt-1 text-xs text-gray-400">More metrics need a new import</div>
        )
      )}
    </div>
  )
}
