/**
 * NodeDetails Tests
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { act } from 'react'
import { NodeDetails } from './NodeDetails'
import { useCanvasStore } from './store'
import { createGraph, toParseResult } from './skins/conformanceFixtures'
import type { IVMNode } from '../../shared/types'

const mockNodes: IVMNode[] = [
  {
    id: 'node-1',
    type: 'file',
    metadata: { label: 'app.ts', path: 'src/app.ts' },
    position: { x: 1, y: 2, z: 3 },
    lod: 0,
  },
  {
    id: 'node-2',
    type: 'class',
    metadata: { label: 'Application', path: 'src/Application.ts' },
    position: { x: 4, y: 5, z: 6 },
    lod: 1,
  },
]

describe('NodeDetails', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset()
  })

  it('renders nothing when no node is selected', () => {
    const { container } = render(<NodeDetails nodes={mockNodes} />)
    expect(container.firstChild).toBeNull()
  })

  it('displays selected node details', () => {
    useCanvasStore.getState().selectNode('node-1')

    render(<NodeDetails nodes={mockNodes} />)

    expect(screen.getAllByText('app.ts').length).toBeGreaterThan(0)
    expect(screen.getByText('file')).toBeDefined()
    expect(screen.getByText('node-1')).toBeDefined()
  })

  it('displays node position', () => {
    useCanvasStore.getState().selectNode('node-1')

    render(<NodeDetails nodes={mockNodes} />)

    expect(screen.getByText(/x: 1.00, y: 2.00, z: 3.00/)).toBeDefined()
  })

  it('displays node metadata', () => {
    useCanvasStore.getState().selectNode('node-2')

    render(<NodeDetails nodes={mockNodes} />)

    expect(screen.getByText('path:')).toBeDefined()
    expect(screen.getByText('src/Application.ts')).toBeDefined()
  })

  it('displays LOD level', () => {
    useCanvasStore.getState().selectNode('node-2')

    render(<NodeDetails nodes={mockNodes} />)

    expect(screen.getByText('LOD Level')).toBeDefined()
    expect(screen.getByText('1')).toBeDefined()
  })

  it('deselects node when close button is clicked', () => {
    useCanvasStore.getState().selectNode('node-1')

    render(<NodeDetails nodes={mockNodes} />)

    const closeButton = screen.getByLabelText('Close')

    act(() => {
      closeButton.click()
    })

    expect(useCanvasStore.getState().selectedNodeId).toBeNull()
  })

  it('deselects node when deselect button is clicked', () => {
    useCanvasStore.getState().selectNode('node-1')

    render(<NodeDetails nodes={mockNodes} />)

    const deselectButton = screen.getByText('Deselect Node')

    act(() => {
      deselectButton.click()
    })

    expect(useCanvasStore.getState().selectedNodeId).toBeNull()
  })

  it('updates when selection changes', () => {
    useCanvasStore.getState().selectNode('node-1')

    const { rerender } = render(<NodeDetails nodes={mockNodes} />)

    expect(screen.getAllByText('app.ts').length).toBeGreaterThan(0)

    // Change selection
    act(() => {
      useCanvasStore.getState().selectNode('node-2')
    })
    rerender(<NodeDetails nodes={mockNodes} />)

    expect(screen.getAllByText('Application').length).toBeGreaterThan(0)
  })

  it('displays correct icon for each node type', () => {
    useCanvasStore.getState().selectNode('node-1')

    render(<NodeDetails nodes={mockNodes} />)

    // File icon
    expect(screen.getByText('📄')).toBeDefined()
  })

  describe('class and interface method list', () => {
    const at = (id: string, type: IVMNode['type'], properties: Record<string, unknown>) =>
      ({
        id,
        type,
        lod: 4,
        position: { x: 0, y: 0, z: 0 },
        metadata: { label: id, path: 'a.ts', properties },
        ...(type === 'method' && { parentId: 'Shape' }),
      }) as IVMNode

    const shape = at('Shape', 'class', { methodCount: 2, isExported: true })
    const area = at('Shape.area', 'method', { visibility: 'public', parameters: 1 })
    const hidden = at('Shape.hidden', 'method', { visibility: 'private' })
    const iface = at('Iface', 'interface', { methodCount: 1, methods: ['draw'] })
    const graphNodes = [shape, area, hidden, iface]

    function open(id: string, withGraph = true) {
      if (withGraph) {
        useCanvasStore.getState().setParseResult(toParseResult(createGraph(graphNodes, [])))
      }
      useCanvasStore.getState().selectNode(id)
      return render(<NodeDetails nodes={graphNodes} />)
    }

    it('shows the methods of a selected class', () => {
      open('Shape')
      expect(screen.getByRole('list', { name: 'Methods (2)' })).toBeDefined()
      expect(screen.getAllByRole('listitem')).toHaveLength(2)
    })

    it('has no separate "Methods" count row for a class', () => {
      open('Shape')
      expect(screen.queryByText('Methods')).toBeNull()
    })

    it('leaves methods and methodCount out of the raw dump, and keeps the other properties', () => {
      open('Shape')
      const dump = screen.getByText('properties:').parentElement?.textContent ?? ''
      expect(dump).not.toContain('methodCount')
      expect(dump).not.toContain('methods')
      expect(dump).toContain('isExported')
    })

    it('shows the method names of an interface', () => {
      open('Iface')
      expect(screen.getByRole('list', { name: 'Methods (1)' })).toBeDefined()
      expect(screen.getByText('draw')).toBeDefined()
      expect(screen.queryByText('Methods')).toBeNull()
    })

    it('shows no list for other nodes', () => {
      open('Shape.area')
      expect(screen.queryByTestId('method-list')).toBeNull()
    })

    it('does not crash without a graph in the store', () => {
      open('Shape', false)
      expect(screen.getByTestId('node-details')).toBeDefined()
    })
  })

  describe('method signature', () => {
    const cls: IVMNode = {
      id: 'src/a b.ts:Shape',
      type: 'class',
      lod: 4,
      position: { x: 0, y: 0, z: 0 },
      metadata: { label: 'Shape', path: 'a.ts' },
    }
    const area: IVMNode = {
      id: 'src/a b.ts:Shape.area',
      type: 'method',
      lod: 5,
      position: { x: 0, y: 0, z: 0 },
      parentId: cls.id,
      metadata: {
        label: 'Shape.area',
        path: 'a.ts',
        properties: {
          visibility: 'protected',
          isAsync: true,
          isStatic: false,
          isGenerator: false,
          isConstructor: false,
          parameters: 2,
          returnType: 'number',
          depth: 3,
        },
      },
    }
    const all = [cls, area]

    function open(nodes: IVMNode[] = all) {
      useCanvasStore.getState().setParseResult(toParseResult(createGraph(nodes, [])))
      useCanvasStore.getState().selectNode(area.id)
      return render(<NodeDetails nodes={nodes} />)
    }

    it('shows the signature right below the Type row', () => {
      open()
      const sig = screen.getByTestId('method-signature')
      expect(sig.textContent).toContain('area (2 params)')
      expect(sig.textContent).toContain('→ number')
      const typeRow = screen.getByText('Type').parentElement as HTMLElement
      expect(typeRow.nextElementSibling?.contains(sig)).toBe(true)
    })

    it('leaves the signature keys, Visibility and the raw Parent out of the dump', () => {
      open()
      const dump = screen.getByText('properties:').parentElement?.textContent ?? ''
      for (const key of [
        'visibility',
        'isStatic',
        'isAsync',
        'isGenerator',
        'isConstructor',
        'parameters',
        'returnType',
      ]) {
        expect(dump).not.toContain(key)
      }
      expect(dump).toContain('depth')
      expect(screen.queryByText('Visibility')).toBeNull()
      expect(screen.queryByText('Parent')).toBeNull()
    })

    it('the parent button selects the parent and requests the flight to it, nothing else', () => {
      open()
      fireEvent.click(screen.getByRole('button', { name: 'Go to parent class Shape' }))
      expect(useCanvasStore.getState().selectedNodeId).toBe(cls.id)
      expect(useCanvasStore.getState().pendingFlyToNodeId).toBe(cls.id)
    })

    it('has no parent row when the parent is not in the nodes', () => {
      open([area])
      expect(screen.getByTestId('method-signature')).toBeDefined()
      expect(screen.queryByText('Parent class')).toBeNull()
    })

    it('shows no signature for a class', () => {
      useCanvasStore.getState().selectNode(cls.id)
      render(<NodeDetails nodes={all} />)
      expect(screen.queryByTestId('method-signature')).toBeNull()
    })
  })
  describe('file metrics', () => {
    const metrics = {
      loc: 620,
      classCount: 2,
      functionCount: 9,
      averageComplexity: 6,
      maxComplexity: 14,
      maxNestingDepth: 3,
    }
    const fileNode = (
      metadata: Record<string, unknown>,
      type: IVMNode['type'] = 'file'
    ): IVMNode => ({
      id: 'src/a b.ts',
      type,
      lod: 1,
      position: { x: 0, y: 0, z: 0 },
      metadata: {
        label: 'a b.ts',
        path: '/work/src/a b.ts',
        language: 'typescript',
        loc: 620,
        complexity: 14,
        ...metadata,
      },
    })
    const open = (node: IVMNode) => {
      useCanvasStore.getState().selectNode(node.id)
      return render(<NodeDetails nodes={[node]} />)
    }
    const dumpText = () => screen.getByText('Metadata').parentElement?.textContent ?? ''

    it('shows the metrics right below the Type row', () => {
      open(fileNode({ properties: { metrics } }))
      const section = screen.getByTestId('file-metrics')
      const typeRow = screen.getByText('Type').parentElement as HTMLElement
      expect(typeRow.nextElementSibling?.contains(section)).toBe(true)
      expect(section.textContent).toContain('Max complexity')
    })

    it('leaves metrics, parseError, loc, complexity and path out of the dump of a file', () => {
      open(fileNode({ properties: { metrics, parseError: 'x', isExported: true } }))
      const dump = dumpText()
      for (const key of ['loc:', 'complexity:', 'path:', 'metrics:', 'parseError:']) {
        expect(dump).not.toContain(key)
      }
      expect(dump).toContain('language:')
      expect(dump).toContain('isExported')
    })

    it('leaves the properties key out when metrics was all there was', () => {
      open(fileNode({ properties: { metrics } }))
      expect(dumpText()).not.toContain('properties:')
    })

    it('shows no metrics and keeps loc and path in the dump for other nodes', () => {
      open(fileNode({ properties: { metrics } }, 'class'))
      expect(screen.queryByTestId('file-metrics')).toBeNull()
      expect(dumpText()).toContain('loc:')
      expect(dumpText()).toContain('path:')
      expect(dumpText()).toContain('metrics')
    })
  })

  describe('call relationships', () => {
    const at = (id: string, type: IVMNode['type'], parentId?: string): IVMNode => ({
      id,
      type,
      lod: 4,
      position: { x: 0, y: 0, z: 0 },
      metadata: { label: id, path: 'a.ts' },
      ...(parentId !== undefined && { parentId }),
    })
    const graphNodes = [
      at('f', 'file'),
      at('A', 'class'),
      at('A.run', 'method', 'A'),
      at('helper', 'function'),
      at('limit', 'variable'),
    ]
    const callEdge = {
      id: 'A.run--calls--helper',
      source: 'A.run',
      target: 'helper',
      type: 'calls' as const,
      lod: 4,
      metadata: {},
    }

    const open = (id: string) => {
      useCanvasStore.getState().clearWorkspaceData()
      useCanvasStore.getState().setParseResult(toParseResult(createGraph(graphNodes, [callEdge])))
      useCanvasStore.getState().selectNode(id)
      render(<NodeDetails nodes={graphNodes} />)
    }

    it('shows the section for a method and for a class', () => {
      open('A.run')
      expect(screen.getByTestId('call-relationships')).toBeDefined()
      cleanup()
      open('A')
      expect(screen.getByTestId('call-relationships')).toBeDefined()
    })

    it('shows the section for a function and a file, and not for a variable', () => {
      open('helper')
      expect(screen.getByRole('heading', { name: 'Called by (1)' })).toBeDefined()
      cleanup()
      open('f')
      expect(screen.getByRole('heading', { name: 'Top-level calls (0)' })).toBeDefined()
      cleanup()
      open('limit')
      expect(screen.queryByTestId('call-relationships')).toBeNull()
    })

    it('puts the section ahead of the ID', () => {
      open('A.run')
      const section = screen.getByTestId('call-relationships')
      const id = screen.getByText('ID')
      expect(
        section.compareDocumentPosition(id) & window.Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
    })

    it('selects the clicked entry', () => {
      open('A.run')
      fireEvent.click(screen.getByRole('button', { name: /helper/ }))
      expect(useCanvasStore.getState().selectedNodeId).toBe('helper')
    })
  })
})
