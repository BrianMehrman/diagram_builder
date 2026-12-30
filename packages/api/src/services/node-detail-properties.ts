/**
 * The detail properties of a method, function or file node
 *
 * The parser keeps these in the node's metadata, which the storage writes as JSON text. The graph
 * query reads that text for method, function and file nodes only; this reader keeps a short
 * whitelist of keys with the right types and drops everything else. The text is untrusted.
 */

export interface NodeDetailProperties {
  isStatic?: boolean
  isAsync?: boolean
  isGenerator?: boolean
  isConstructor?: boolean
  parameters?: number
  returnType?: string
  metrics?: Record<(typeof METRIC_KEYS)[number], number>
  parseError?: string
}

const METRIC_KEYS = [
  'loc',
  'classCount',
  'functionCount',
  'averageComplexity',
  'maxComplexity',
  'maxNestingDepth',
] as const

type Kind = 'boolean' | 'count' | 'text' | 'metrics'

const WHITELIST: Record<string, Record<string, Kind>> = {
  method: {
    isStatic: 'boolean',
    isAsync: 'boolean',
    isGenerator: 'boolean',
    isConstructor: 'boolean',
    parameters: 'count',
    returnType: 'text',
  },
  function: { parameters: 'count', isAsync: 'boolean', isGenerator: 'boolean' },
  file: { metrics: 'metrics', parseError: 'text' },
}

function own(source: object, key: string): unknown {
  return Object.prototype.hasOwnProperty.call(source, key)
    ? (source as Record<string, unknown>)[key]
    : undefined
}

function asRecord(value: unknown): object | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : undefined
}

function readMetrics(value: unknown): NodeDetailProperties['metrics'] {
  const source = asRecord(value)
  if (!source) return undefined
  const out: Record<string, number> = {}
  for (const key of METRIC_KEYS) {
    const metric = own(source, key)
    if (typeof metric !== 'number' || !Number.isFinite(metric)) return undefined
    out[key] = metric
  }
  return out as NodeDetailProperties['metrics']
}

/** The whitelisted values of the stored text for this node type, or undefined when there are none */
export function readNodeDetailProperties(
  stored: unknown,
  nodeType: string
): NodeDetailProperties | undefined {
  const keys = Object.prototype.hasOwnProperty.call(WHITELIST, nodeType)
    ? WHITELIST[nodeType]
    : undefined
  if (!keys || typeof stored !== 'string' || stored === '') return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(stored)
  } catch {
    return undefined
  }
  const root = asRecord(parsed)
  const properties = root && asRecord(own(root, 'properties'))
  if (!properties) return undefined

  const out: Record<string, unknown> = {}
  for (const [key, kind] of Object.entries(keys)) {
    const value = own(properties, key)
    if (kind === 'boolean' && typeof value === 'boolean') out[key] = value
    else if (kind === 'count' && typeof value === 'number' && Number.isInteger(value) && value >= 0)
      out[key] = value
    else if (kind === 'text' && typeof value === 'string' && value !== '') out[key] = value
    else if (kind === 'metrics') {
      const metrics = readMetrics(value)
      if (metrics) out[key] = metrics
    }
  }
  return Object.keys(out).length > 0 ? (out as NodeDetailProperties) : undefined
}
