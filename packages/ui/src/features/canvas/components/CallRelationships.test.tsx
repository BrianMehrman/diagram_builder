import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { CallRelationships } from './CallRelationships'
import { useCanvasStore } from '../store'
import { createGraph, toParseResult } from '../skins/conformanceFixtures'
import type { IVMEdge, IVMNode } from '../../../shared/types'

const node = (
  id: string,
  type: IVMNode['type'],
  label: string = id,
  parentId?: string
): IVMNode => ({
  id,
  type,
  lod: 4,
  position: { x: 0, y: 0, z: 0 },
  metadata: { label, path: 'a.ts' },
  ...(parentId !== undefined && { parentId }),
})

const call = (source: string, target: string, uncertain?: boolean): IVMEdge => ({
  id: `${source}--calls--${target}`,
  source,
  target,
  type: 'calls',
  lod: 4,
  metadata: uncertain === undefined ? {} : { properties: { uncertain } },
})

const klass = node('A', 'class', 'A')
const run = node('A.run', 'method', 'A.run', 'A')
const stop = node('A.stop', 'method', 'A.stop', 'A')
const go = node('B.go', 'method', 'Service.go', 'B')
const helper = node('helper', 'function', 'helper')
const file = node('f', 'file', 'main.ts')

function load(nodes: IVMNode[], edges: IVMEdge[]) {
  useCanvasStore.getState().setParseResult(toParseResult(createGraph(nodes, edges)))
  return nodes
}

const section = (name: string) => screen.getByRole('list', { name })

describe('CallRelationships', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
    useCanvasStore.getState().clearWorkspaceData()
  })

  it('shows counts, labels and icons of what a method calls and who calls it', () => {
    const nodes = load(
      [klass, run, go, helper, file],
      [call('A.run', 'helper'), call('A.run', 'B.go'), call('f', 'A.run')]
    )
    render(<CallRelationships node={run} nodes={nodes} />)
    expect(screen.getByRole('heading', { name: 'Calls (2)' })).toBeDefined()
    expect(screen.getByRole('heading', { name: 'Called by (1)' })).toBeDefined()
    const calls = within(section('Calls (2)'))
    expect(calls.getAllByRole('button')).toHaveLength(2)
    expect(calls.getByText('⚡')).toBeDefined()
    expect(calls.getByText('🔧')).toBeDefined()
    expect(within(section('Called by (1)')).getByText('📄')).toBeDefined()
  })

  it('dims the class prefix of a method label', () => {
    const nodes = load([run, go], [call('A.run', 'B.go')])
    render(<CallRelationships node={run} nodes={nodes} />)
    const prefix = screen.getByText('Service.')
    expect(prefix.className).toContain('text-gray-400')
    expect(screen.getByText('go')).toBeDefined()
  })

  it('does not split a file name at its dot', () => {
    const nodes = load([run, file], [call('A.run', 'f')])
    render(<CallRelationships node={run} nodes={nodes} />)
    expect(screen.getAllByText('main.ts').length).toBeGreaterThan(0)
    expect(screen.queryByText('main.')).toBeNull()
  })

  it('cuts a long label at 40 characters and keeps it whole in the title and for readers', () => {
    const long = 'a'.repeat(60)
    const big = node('big', 'function', long)
    const nodes = load([run, big], [call('A.run', 'big')])
    render(<CallRelationships node={run} nodes={nodes} />)
    const button = screen.getByRole('button')
    expect(button.getAttribute('title')).toBe(long)
    const visible = [...button.querySelectorAll('[aria-hidden="true"]')]
      .map((el) => el.textContent)
      .join(' ')
    expect(visible).toContain('a'.repeat(39) + '…')
    expect(visible).not.toContain('a'.repeat(41))
    expect(screen.getByRole('button', { name: new RegExp(long) })).toBeDefined()
  })

  it('shows None under a header with no entries', () => {
    const nodes = load([run, helper], [call('A.run', 'helper')])
    render(<CallRelationships node={run} nodes={nodes} />)
    expect(screen.getByRole('heading', { name: 'Called by (0)' })).toBeDefined()
    expect(screen.getByText('None').className).toContain('text-gray-400')
  })

  it('shows the first 5 entries and a line with the rest that is not a button', () => {
    const targets = Array.from({ length: 6 }, (_, i) => node(`t${i}`, 'function', `t${i}`))
    const nodes = load(
      [run, ...targets],
      targets.map((t) => call('A.run', t.id))
    )
    render(<CallRelationships node={run} nodes={nodes} />)
    expect(screen.getByRole('heading', { name: 'Calls (6)' })).toBeDefined()
    expect(within(section('Calls (6)')).getAllByRole('button')).toHaveLength(5)
    expect(screen.getByText('…1 more').closest('button')).toBeNull()
  })

  it('selects and flies to the other node on click', () => {
    const nodes = load([run, helper], [call('A.run', 'helper')])
    render(<CallRelationships node={run} nodes={nodes} />)
    fireEvent.click(screen.getByRole('button'))
    const state = useCanvasStore.getState()
    expect(state.selectedNodeId).toBe('helper')
    expect(state.pendingFlyToNodeId).toBe('helper')
  })

  it('marks a call matched by name only, with a text explanation', () => {
    const nodes = load(
      [run, helper, go],
      [call('A.run', 'helper', true), call('A.run', 'B.go', false)]
    )
    render(<CallRelationships node={run} nodes={nodes} />)
    const [uncertain, certain] = screen.getAllByRole('button')
    expect(uncertain!.textContent).toContain('?')
    expect(uncertain!.textContent).toContain('matched by name only')
    expect(certain!.textContent).not.toContain('?')
  })

  it('shows Calls unavailable when no graph is loaded', () => {
    render(<CallRelationships node={run} nodes={[run]} />)
    expect(screen.getByText('Calls unavailable')).toBeDefined()
    expect(screen.queryByRole('heading')).toBeNull()
  })

  it('shows the raw id of a node that is not in nodes', () => {
    load([run, helper], [call('A.run', 'helper')])
    render(<CallRelationships node={run} nodes={[run]} />)
    expect(screen.getByRole('button').textContent).toContain('helper')
    expect(screen.getByText('❓')).toBeDefined()
  })

  describe('a class', () => {
    it('reads the calls of its methods, with the own method before the arrow', () => {
      const nodes = load(
        [klass, run, stop, go, helper],
        [call('A.run', 'B.go'), call('helper', 'A.stop'), call('helper', 'A')]
      )
      render(<CallRelationships node={klass} nodes={nodes} />)
      expect(screen.getByRole('heading', { name: 'Calls (1)' })).toBeDefined()
      expect(screen.getByRole('heading', { name: 'Called by (2)' })).toBeDefined()
      const out = within(section('Calls (1)')).getByRole('button')
      expect(out.textContent).toMatch(/run\s*→/)
      const incoming = within(section('Called by (2)')).getAllByRole('button')
      expect(incoming[0]!.textContent).not.toMatch(/[←→]/)
      expect(incoming[1]!.textContent).toMatch(/stop\s*←/)
    })

    it('leaves out calls between its own methods, keeps a call to another class', () => {
      const nodes = load([klass, run, stop, go], [call('A.run', 'A.stop'), call('A.stop', 'B.go')])
      render(<CallRelationships node={klass} nodes={nodes} />)
      expect(screen.getByRole('heading', { name: 'Calls (1)' })).toBeDefined()
      expect(screen.getByRole('heading', { name: 'Called by (0)' })).toBeDefined()
    })
  })

  it('shows what a function calls and who calls it', () => {
    const nodes = load([run, helper, go], [call('A.run', 'helper'), call('helper', 'B.go')])
    render(<CallRelationships node={helper} nodes={nodes} />)
    expect(within(section('Calls (1)')).getByTitle('Service.go')).toBeDefined()
    expect(within(section('Called by (1)')).getByTitle('A.run')).toBeDefined()
  })

  it('shows only the top-level calls of a file: nothing calls a file', () => {
    const nodes = load([run, helper, file], [call('f', 'helper'), call('helper', 'A.run')])
    render(<CallRelationships node={file} nodes={nodes} />)
    expect(within(section('Top-level calls (1)')).getByTitle('helper')).toBeDefined()
    expect(screen.queryByRole('heading', { name: /Called by/ })).toBeNull()
  })

  describe.each(['architect', 'gardener'] as const)('with the %s skin', (skin) => {
    it('gives the same store calls', () => {
      const nodes = load([run, helper], [call('A.run', 'helper')])
      useCanvasStore.getState().setActiveSkin(skin)
      render(<CallRelationships node={run} nodes={nodes} />)
      fireEvent.click(screen.getByRole('button'))
      const state = useCanvasStore.getState()
      expect(state.selectedNodeId).toBe('helper')
      expect(state.pendingFlyToNodeId).toBe('helper')
    })
  })
})
