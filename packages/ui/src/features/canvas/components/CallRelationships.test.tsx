import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { CallRelationships } from './CallRelationships'
import { useCanvasStore } from '../store'
import { useEdgeFilterStore } from '../edgeFilterStore'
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

/** Functions t0, t1, … */
const functions = (count: number) =>
  Array.from({ length: count }, (_, i) => node(`t${i}`, 'function', `t${i}`))

/** The entries of a list, without its "Show all" / "Show fewer" button */
const entriesOf = (name: string) =>
  within(section(name))
    .queryAllByRole('button')
    .filter((button) => !button.textContent!.startsWith('Show '))

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const type = (field: string, text: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: field }), { target: { value: text } })

describe('CallRelationships', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
    useCanvasStore.getState().clearWorkspaceData()
    useEdgeFilterStore.getState().resetFilter()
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

  it('still lists an uncertain call while the city hides them', () => {
    useEdgeFilterStore.getState().toggleHideUncertain()
    const nodes = load([run, helper], [call('A.run', 'helper', true)])
    render(<CallRelationships node={run} nodes={nodes} />)
    expect(screen.getByRole('button').textContent).toContain('?')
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

  describe('a long list', () => {
    /** run calls each of `count` functions */
    function loadCallees(count: number) {
      const targets = functions(count)
      return load(
        [run, stop, ...targets],
        targets.map((t) => call('A.run', t.id))
      )
    }

    it('has no button and no field with 5 entries', () => {
      const nodes = loadCallees(5)
      render(<CallRelationships node={run} nodes={nodes} />)
      expect(entriesOf('Calls (5)')).toHaveLength(5)
      expect(screen.queryByRole('button', { name: /Show/ })).toBeNull()
      expect(screen.queryByRole('textbox')).toBeNull()
    })

    it('shows the first 5 of 6 entries, all after "Show all", 5 again after "Show fewer"', () => {
      const nodes = loadCallees(6)
      render(<CallRelationships node={run} nodes={nodes} />)
      expect(entriesOf('Calls (6)')).toHaveLength(5)
      expect(screen.queryByRole('textbox')).toBeNull()
      press('Show all 6')
      expect(entriesOf('Calls (6)')).toHaveLength(6)
      press('Show fewer')
      expect(entriesOf('Calls (6)')).toHaveLength(5)
      expect(screen.queryByRole('textbox')).toBeNull()
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('gives the focus to the field when the list opens', () => {
      const nodes = loadCallees(6)
      render(<CallRelationships node={run} nodes={nodes} />)
      press('Show all 6')
      expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Find in calls' }))
    })

    it('filters by the label of the other node, upper or lower case', () => {
      const nodes = loadCallees(12)
      render(<CallRelationships node={run} nodes={nodes} />)
      press('Show all 12')
      expect(screen.getByRole('status').textContent).toBe('12 matches')
      type('Find in calls', 'T1')
      expect(entriesOf('Calls (12)').map((b) => b.title)).toEqual(['t1', 't10', 't11'])
      expect(screen.getByRole('status').textContent).toBe('3 matches')
      expect(screen.getByRole('heading', { name: 'Calls (12)' })).toBeDefined()
      type('Find in calls', 't11')
      expect(screen.getByRole('status').textContent).toBe('1 match')
      type('Find in calls', 'zzz')
      expect(entriesOf('Calls (12)')).toHaveLength(0)
      expect(screen.getByRole('status').textContent).toBe('No match')
    })

    it('starts with an empty field when opened again', () => {
      const nodes = loadCallees(6)
      render(<CallRelationships node={run} nodes={nodes} />)
      press('Show all 6')
      type('Find in calls', 't1')
      press('Show fewer')
      press('Show all 6')
      expect(entriesOf('Calls (6)')).toHaveLength(6)
    })

    it('filters the calls of a class by its own method name too', () => {
      const targets = functions(6)
      const nodes = load(
        [klass, run, stop, ...targets],
        targets.map((t, i) => call(i < 2 ? 'A.stop' : 'A.run', t.id))
      )
      render(<CallRelationships node={klass} nodes={nodes} />)
      press('Show all 6')
      type('Find in calls', 'STOP')
      expect(entriesOf('Calls (6)').map((b) => b.title)).toEqual(['t0', 't1'])
    })

    it('does not match the own method name of a method, which is not shown', () => {
      const nodes = loadCallees(6)
      render(<CallRelationships node={run} nodes={nodes} />)
      press('Show all 6')
      type('Find in calls', 'run')
      expect(screen.getByRole('status').textContent).toBe('No match')
    })

    it('draws at most 100 entries and says so', () => {
      const callers = functions(150)
      const nodes = load(
        [helper, ...callers],
        callers.map((c) => call(c.id, 'helper'))
      )
      render(<CallRelationships node={helper} nodes={nodes} />)
      press('Show all 150')
      expect(entriesOf('Called by (150)')).toHaveLength(100)
      expect(screen.getByRole('status').textContent).toBe('100 of 150. Type to find the others.')
      type('Find in called by', 't149')
      expect(entriesOf('Called by (150)').map((b) => b.title)).toEqual(['t149'])
      expect(screen.getByRole('status').textContent).toBe('1 match')
    })

    it('opens and filters each section by itself', () => {
      const out = functions(6)
      const callers = Array.from({ length: 7 }, (_, i) => node(`c${i}`, 'function', `c${i}`))
      const nodes = load(
        [helper, ...out, ...callers],
        [...out.map((t) => call('helper', t.id)), ...callers.map((c) => call(c.id, 'helper'))]
      )
      render(<CallRelationships node={helper} nodes={nodes} />)
      press('Show all 6')
      expect(entriesOf('Called by (7)')).toHaveLength(5)
      press('Show all 7')
      type('Find in calls', 't3')
      expect(entriesOf('Calls (6)')).toHaveLength(1)
      expect(entriesOf('Called by (7)')).toHaveLength(7)
    })

    it('closes the lists and clears the fields when another node is selected', () => {
      const targets = functions(6)
      const nodes = load(
        [run, stop, ...targets],
        targets.flatMap((t) => [call('A.run', t.id), call('A.stop', t.id)])
      )
      const { rerender } = render(<CallRelationships node={run} nodes={nodes} />)
      press('Show all 6')
      type('Find in calls', 't1')
      rerender(<CallRelationships node={stop} nodes={nodes} />)
      expect(screen.queryByRole('textbox')).toBeNull()
      expect(entriesOf('Calls (6)')).toHaveLength(5)
      press('Show all 6')
      expect(entriesOf('Calls (6)')).toHaveLength(6)
    })

    it('selects and flies from a filtered entry', () => {
      const nodes = loadCallees(8)
      render(<CallRelationships node={run} nodes={nodes} />)
      press('Show all 8')
      type('Find in calls', 't7')
      fireEvent.click(entriesOf('Calls (8)')[0]!)
      expect(useCanvasStore.getState().selectedNodeId).toBe('t7')
      expect(useCanvasStore.getState().pendingFlyToNodeId).toBe('t7')
    })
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
