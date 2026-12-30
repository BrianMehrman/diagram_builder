/**
 * What the detail panel says about a file: the levels and colours of its numbers, the path cut
 * to fit, and a defensive reader of the node. The numbers come from the parser through JSON, so
 * any of them may be missing or of the wrong type.
 */

import type { IVMNode } from '../../../shared/types'

export type Level = 'low' | 'medium' | 'high'

/**
 * One colour per level. Contrast on the panel (#1a1f2e): low 9.0:1, medium 9.5:1, high 5.9:1;
 * on black (the worst case below the translucent panel) 11.1, 11.9 and 7.3. The word of the
 * level is shown next to the number, so the colour is never the only carrier.
 */
export const LEVEL_COLOR: Record<Level, string> = {
  low: '#4ade80',
  medium: '#fbbf24',
  high: '#f87171',
}

/** Lines of a file: below 200 low, below 500 medium, else high */
export const locLevel = (loc: number): Level => (loc < 200 ? 'low' : loc < 500 ? 'medium' : 'high')

/** Average complexity: below 5 low, below 10 medium, else high */
export const complexityLevel = (average: number): Level =>
  average < 5 ? 'low' : average < 10 ? 'medium' : 'high'

const MAX_PATH = 50
const MAX_ERROR = 300

/** The end of a long path, from a `/` when there is one, `…` in front, at most 50 characters */
export function truncatePath(path: string): string {
  if (path.length <= MAX_PATH) return path
  const tail = path.slice(-(MAX_PATH - 1))
  const slash = tail.indexOf('/')
  return `…${slash >= 0 && slash < tail.length - 1 ? tail.slice(slash) : tail}`
}

/** A parse error can be a whole stack; the panel shows its start */
export function shortError(text: string): string {
  return text.length <= MAX_ERROR ? text : `${text.slice(0, MAX_ERROR - 1)}…`
}

export interface FileMetricsData {
  path: string | undefined
  loc: number | undefined
  classCount: number | undefined
  functionCount: number | undefined
  averageComplexity: number | undefined
  maxComplexity: number | undefined
  parseError: string | undefined
  /** All five numbers are there; false for an older import, a parse error or odd data */
  complete: boolean
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

/** A count or a line number: finite and not below zero */
function amount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}

export function readFileMetrics(node: IVMNode): FileMetricsData {
  const metadata = asRecord(node.metadata)
  const properties = asRecord(metadata?.properties)
  const metrics = asRecord(properties?.metrics)
  const error = properties?.parseError
  const parseError = typeof error === 'string' && error !== '' ? error : undefined
  const path =
    typeof metadata?.path === 'string' && metadata.path !== '' ? metadata.path : undefined

  // The metrics of an unparsable file are placeholders, so only the line count of the node stays
  const real = parseError === undefined ? metrics : undefined
  const data = {
    path,
    loc: amount(real?.loc) ?? amount(metadata?.loc),
    classCount: amount(real?.classCount),
    functionCount: amount(real?.functionCount),
    averageComplexity: amount(real?.averageComplexity),
    maxComplexity:
      amount(real?.maxComplexity) ??
      (parseError === undefined ? amount(metadata?.complexity) : undefined),
    parseError,
  }
  const { loc, classCount, functionCount, averageComplexity, maxComplexity } = data
  const numbers = [loc, classCount, functionCount, averageComplexity, maxComplexity]
  return { ...data, complete: numbers.every((value) => value !== undefined) }
}
