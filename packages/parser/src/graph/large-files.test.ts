import { describe, it, expect, vi } from 'vitest'

vi.mock('../parser/file-parser', async (importActual) => {
  const actual = await importActual<typeof import('../parser/file-parser')>()
  return {
    ...actual,
    parseContent: vi.fn((...args: Parameters<typeof actual.parseContent>) => {
      if (args[0].includes('UNPARSEABLE')) throw new Error('cannot parse')
      return actual.parseContent(...args)
    }),
  }
})

import { buildDependencyGraph } from './graph-builder'
import { convertNodes } from '../ivm/node-converter'

const LAST = '\nexport function last() {\n  return 1\n}\n'

/** Source of an exact length whose only function is at the very end */
function sourceOfLength(length: number, filler = 'x'): string {
  return '//' + filler.repeat(length - LAST.length - 2) + LAST
}

function graphOf(content: string) {
  return convertNodes(buildDependencyGraph([{ filePath: '/src/big.ts', content }]).getNodes())
}

describe('large files', () => {
  it.each([32767, 32768, 200_000])('finds code at the end of a %i character file', (length) => {
    const content = sourceOfLength(length)
    expect(content).toHaveLength(length)

    const last = graphOf(content).find((n) => n.type === 'function')
    expect(last?.metadata.label).toBe('last')
    expect(last?.metadata.location).toMatchObject({ startLine: 2, endLine: 4 })
  })

  it('handles large files with multi-byte characters', () => {
    const last = graphOf(sourceOfLength(100_000, '語')).find((n) => n.type === 'function')
    expect(last?.metadata.label).toBe('last')
  })
})

describe('files that cannot be parsed', () => {
  it('keeps the file and records why it has no contents', () => {
    const nodes = graphOf('UNPARSEABLE')
    expect(nodes).toHaveLength(1)
    expect(nodes[0]?.metadata.properties?.parseError).toBe('cannot parse')
  })
})
