import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { FileMetrics } from './FileMetrics'
import { LEVEL_COLOR } from './fileMetricsUtils'
import type { IVMNode } from '../../../shared/types'

const metrics = {
  loc: 620,
  classCount: 2,
  functionCount: 9,
  averageComplexity: 6,
  maxComplexity: 14,
  maxNestingDepth: 3,
}

const file = (metadata: Record<string, unknown>): IVMNode =>
  ({
    id: 'src/a b.ts',
    type: 'file',
    lod: 1,
    position: { x: 0, y: 0, z: 0 },
    metadata: { label: 'a b.ts', path: 'src/a b.ts', ...metadata },
  }) as IVMNode

/** The value cell of a row, by its term */
const valueOf = (term: string): HTMLElement => {
  const dt = screen.getByText(term, { selector: 'dt' })
  return dt.nextElementSibling as HTMLElement
}

describe('FileMetrics', () => {
  it('shows the five metrics in a description list under a Metrics heading', () => {
    render(<FileMetrics node={file({ properties: { metrics } })} />)
    const list = screen.getByRole('group', { name: 'Metrics' })
    expect(list.querySelector('dl')).not.toBeNull()
    expect(within(list).getAllByRole('term').length).toBeGreaterThanOrEqual(5)
    expect(valueOf('LOC').textContent).toContain('620')
    expect(valueOf('Classes').textContent).toBe('2')
    expect(valueOf('Functions').textContent).toBe('9')
    expect(valueOf('Average complexity').textContent).toContain('6')
    expect(valueOf('Max complexity').textContent).toBe('14')
  })

  it('colours LOC and average complexity and says the level in words', () => {
    render(<FileMetrics node={file({ properties: { metrics } })} />)
    const loc = valueOf('LOC')
    expect(loc).toHaveProperty('title', 'high')
    expect(loc.textContent).toContain('high')
    expect(loc.style.color).toBe('rgb(248, 113, 113)')
    const average = valueOf('Average complexity')
    expect(average.textContent).toContain('medium')
    expect(average).toHaveProperty('title', 'medium')
    expect(average.style.color).toBe('rgb(251, 191, 36)')
    expect(LEVEL_COLOR.medium).toBe('#fbbf24')
  })

  it('shows classes, functions and max complexity as plain numbers', () => {
    render(<FileMetrics node={file({ properties: { metrics } })} />)
    for (const term of ['Classes', 'Functions', 'Max complexity']) {
      const cell = valueOf(term)
      expect(cell.style.color).toBe('')
      expect(cell.title).toBe('')
    }
  })

  it('without metrics shows LOC and max complexity of the node and the hint', () => {
    render(<FileMetrics node={file({ loc: 150, complexity: 4 })} />)
    expect(valueOf('LOC').textContent).toContain('150')
    expect(valueOf('Max complexity').textContent).toBe('4')
    expect(screen.queryByText('Classes', { selector: 'dt' })).toBeNull()
    expect(screen.queryByText('Functions', { selector: 'dt' })).toBeNull()
    expect(screen.queryByText('Average complexity', { selector: 'dt' })).toBeNull()
    expect(screen.getByText('More metrics need a new import')).toBeDefined()
  })

  it('without anything shows no crash and no number rows, only the hint', () => {
    render(<FileMetrics node={file({})} />)
    expect(screen.queryByText('LOC', { selector: 'dt' })).toBeNull()
    expect(screen.getByText('More metrics need a new import')).toBeDefined()
  })

  it('a parse error shows the message and no complexity or counts, LOC may stay', () => {
    render(
      <FileMetrics
        node={file({ loc: 30, properties: { metrics, parseError: 'Unexpected token' } })}
      />
    )
    expect(screen.getByText('Could not be parsed')).toBeDefined()
    expect(screen.getByText('Unexpected token')).toBeDefined()
    expect(valueOf('LOC').textContent).toContain('30')
    for (const term of ['Classes', 'Functions', 'Average complexity', 'Max complexity']) {
      expect(screen.queryByText(term, { selector: 'dt' })).toBeNull()
    }
    expect(screen.queryByText('More metrics need a new import')).toBeNull()
  })

  it('shows a long parse error as text that wraps, and never as markup', () => {
    const error = `<img src=x onerror=alert(1)> ${'word '.repeat(400)}`
    const { container } = render(<FileMetrics node={file({ properties: { parseError: error } })} />)
    expect(container.querySelector('img')).toBeNull()
    const text = screen.getByText(/<img src=x/)
    expect(text.textContent?.length).toBeLessThanOrEqual(300)
    expect(text.className).toContain('break-words')
    expect(text.className).toContain('overflow-y-auto')
  })

  it('ignores values of the wrong type', () => {
    render(
      <FileMetrics
        node={file({
          loc: 'many',
          properties: {
            metrics: { ...metrics, loc: '620', classCount: null, averageComplexity: Number.NaN },
          },
        })}
      />
    )
    expect(screen.queryByText('LOC', { selector: 'dt' })).toBeNull()
    expect(screen.queryByText('Classes', { selector: 'dt' })).toBeNull()
    expect(screen.queryByText('Average complexity', { selector: 'dt' })).toBeNull()
    expect(valueOf('Functions').textContent).toBe('9')
    expect(screen.queryByText('NaN')).toBeNull()
  })

  it('shows a short path as it is', () => {
    render(<FileMetrics node={file({ path: 'src/a b.ts' })} />)
    expect(valueOf('Path').textContent).toBe('src/a b.ts')
  })

  it('shows a long absolute path cut, with the full path as title and for screen readers', () => {
    const full =
      '/Users/someone/projects/diagram_builder/packages/ui/src/features/canvas/NodeDetails.tsx'
    render(<FileMetrics node={file({ path: full })} />)
    const cell = valueOf('Path')
    expect(cell).toHaveProperty('title', full)
    expect(within(cell).getByText(/^…\//).getAttribute('aria-hidden')).toBe('true')
    expect(within(cell).getByText(full).className).toContain('sr-only')
    expect(within(cell).getByText(/^…\//).textContent?.length).toBeLessThanOrEqual(50)
  })

  it('builds no id from the node id', () => {
    const { container } = render(<FileMetrics node={file({ properties: { metrics } })} />)
    const ids = [...container.querySelectorAll('[id]')].map((el) => el.id)
    expect(ids.length).toBeGreaterThan(0)
    for (const id of ids) expect(id).not.toContain('src/a b.ts')
  })
})
