import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MethodList } from './MethodList'
import { createGraph } from '../skins/conformanceFixtures'
import { methodColor } from '../interior/methodLook'
import { insideMethods } from '../interior/insideMethods'
import { methodsByParent } from '../interior/methodIndex'
import type { IVMGraph, IVMNode } from '../../../shared/types'

const position = { x: 0, y: 0, z: 0 }

const structure = (type: 'class' | 'interface', properties: Record<string, unknown> = {}) =>
  ({
    id: 'A',
    type,
    lod: 4,
    position,
    metadata: { label: 'A', path: 'a.ts', properties },
  }) as IVMNode

const method = (name: string, properties: Record<string, unknown> = {}): IVMNode => ({
  id: `A.${name}`,
  type: 'method',
  lod: 5,
  position,
  parentId: 'A',
  metadata: { label: `A.${name}`, path: 'a.ts', properties },
})

function setup(
  methods: IVMNode[],
  holder: IVMNode = structure('class')
): { graph: IVMGraph; holder: IVMNode } {
  return { graph: createGraph([holder, ...methods], []), holder }
}

const colorOf = (hex: string): string => {
  const probe = document.createElement('span')
  probe.style.backgroundColor = hex
  return probe.style.backgroundColor
}

const rows = () => screen.getAllByRole('listitem')

describe('MethodList', () => {
  it('shows the count in an accessible list', () => {
    const { graph, holder } = setup([method('a'), method('b')])
    render(<MethodList structure={holder} graph={graph} />)
    expect(screen.getByText('Methods (2)')).toBeDefined()
    expect(screen.getByRole('list', { name: 'Methods (2)' })).toBeDefined()
    expect(rows()).toHaveLength(2)
  })

  it('shows name, parameter count and return type', () => {
    const { graph, holder } = setup([
      method('parse', { visibility: 'public', parameters: 2, returnType: 'ParseResult' }),
    ])
    render(<MethodList structure={holder} graph={graph} />)
    const row = rows()[0]!
    expect(row.textContent).toContain('parse')
    expect(row.textContent).toContain('(2 params)')
    expect(row.textContent).toContain('→ ParseResult')
  })

  it('says "1 param" for one parameter', () => {
    const { graph, holder } = setup([method('one', { parameters: 1 })])
    render(<MethodList structure={holder} graph={graph} />)
    expect(rows()[0]!.textContent).toContain('(1 param)')
  })

  it('names the list also when the node id has spaces', () => {
    const holder = { ...structure('class'), id: 'my folder/a b.ts:A' }
    const { graph } = setup([{ ...method('a'), parentId: holder.id }], holder)
    render(<MethodList structure={holder} graph={graph} />)
    expect(screen.getByRole('list', { name: 'Methods (1)' })).toBeDefined()
  })

  it('hides zero parameters, a missing return type and anything undefined', () => {
    const { graph, holder } = setup([method('run', { parameters: 0 }), method('bare')])
    render(<MethodList structure={holder} graph={graph} />)
    for (const row of rows()) {
      expect(row.textContent).not.toContain('params')
      expect(row.textContent).not.toContain('→')
      expect(row.textContent).not.toContain('undefined')
    }
  })

  it('ignores values of the wrong type', () => {
    const { graph, holder } = setup([
      method('odd', { parameters: '3', returnType: 5, isAsync: 'yes' }),
    ])
    render(<MethodList structure={holder} graph={graph} />)
    expect(rows()[0]!.textContent).toBe('publicodd')
  })

  it('tags async, static, gen and ctor', () => {
    const { graph, holder } = setup([
      method('go', { isAsync: true, isStatic: true, isGenerator: true }),
      method('constructor', { isConstructor: true }),
      method('__init__'),
    ])
    render(<MethodList structure={holder} graph={graph} />)
    const byName = (name: string) => rows().find((r) => r.textContent?.includes(name))!
    const go = byName('go')
    for (const tag of ['async', 'static', 'gen']) expect(within(go).getByText(tag)).toBeDefined()
    expect(within(byName('constructor')).getByText('ctor')).toBeDefined()
    expect(within(byName('__init__')).getByText('ctor')).toBeDefined()
    expect(within(go).queryByText('ctor')).toBeNull()
  })

  it('keeps the order of methodsByParent', () => {
    const { graph, holder } = setup([
      method('hidden', { visibility: 'private' }),
      method('shown', { visibility: 'public' }),
      method('guarded', { visibility: 'protected' }),
    ])
    render(<MethodList structure={holder} graph={graph} />)
    const expected = (methodsByParent(graph).get('A') ?? []).map((n) => n.id.replace('A.', ''))
    expect(expected).toEqual(['shown', 'guarded', 'hidden'])
    expect(rows().map((r) => expected.findIndex((n) => r.textContent?.includes(n)))).toEqual([
      0, 1, 2,
    ])
  })

  it('dots have the colour methodColor gives the same entries', () => {
    const { graph, holder } = setup([
      method('a', { visibility: 'public' }),
      method('b', { visibility: 'protected' }),
      method('c', { visibility: 'private' }),
      method('d', { visibility: 'public', isStatic: true }),
      method('constructor', { visibility: 'public' }),
    ])
    render(<MethodList structure={holder} graph={graph} />)
    const entries = insideMethods(holder, methodsByParent(graph).get('A') ?? [])
    const dots = screen.getAllByTestId('method-dot')
    expect(dots).toHaveLength(entries.length)
    entries.forEach((entry, index) => {
      expect(dots[index]!.style.backgroundColor).toBe(colorOf(methodColor(entry)))
    })
    expect(new Set(dots.map((d) => d.style.backgroundColor)).size).toBe(5)
  })

  it('does not leave the visibility to the colour alone', () => {
    const { graph, holder } = setup([method('a', { visibility: 'private' }), method('b')])
    render(<MethodList structure={holder} graph={graph} />)
    // Sorted: public first (b has no stored visibility and reads as public, as the colour does)
    const [first, second] = screen.getAllByTestId('method-dot')
    expect(first!.getAttribute('title')).toBe('public')
    expect(second!.getAttribute('title')).toBe('private')
    expect(second!.getAttribute('aria-hidden')).toBe('true')
    expect(within(rows()[1]!).getByText('private').className).toContain('sr-only')
  })

  it('shows "No methods" for a class without method nodes', () => {
    const { graph, holder } = setup([])
    render(<MethodList structure={holder} graph={graph} />)
    expect(screen.getByText('No methods')).toBeDefined()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('scrolls only when there are more than 6 entries', () => {
    const six = setup(Array.from({ length: 6 }, (_, i) => method(`m${i}`)))
    const { unmount } = render(<MethodList structure={six.holder} graph={six.graph} />)
    expect(screen.getByRole('list').className).not.toContain('overflow-y-auto')
    unmount()
    const seven = setup(Array.from({ length: 7 }, (_, i) => method(`m${i}`)))
    render(<MethodList structure={seven.holder} graph={seven.graph} />)
    expect(screen.getByRole('list').className).toContain('max-h-48')
    expect(screen.getByRole('list').className).toContain('overflow-y-auto')
  })

  it('shows the names of an interface, without dots or tags', () => {
    const holder = structure('interface', { methods: ['area', 'area', 'name'] })
    const { graph } = setup([], holder)
    render(<MethodList structure={holder} graph={graph} />)
    expect(screen.getByText('Methods (3)')).toBeDefined()
    expect(rows().map((r) => r.textContent)).toEqual(['area', 'area', 'name'])
    expect(screen.queryAllByTestId('method-dot')).toHaveLength(0)
  })

  it('shows "No methods" for an interface without names', () => {
    const holder = structure('interface')
    const { graph } = setup([], holder)
    render(<MethodList structure={holder} graph={graph} />)
    expect(screen.getByText('No methods')).toBeDefined()
  })
})
