/**
 * Call navigation (14-7): from an entry of the call panel to the camera. The real store, the real
 * panel, usePendingFlyTo and planFlight work together; only flyToNode is a fake where the test
 * wants to see its arguments. The city layout has no methods, so no method has a layout place.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { SemanticTier } from '@diagram-builder/core'
import { useCanvasStore } from '../canvas/store'
import { NodeDetails } from '../canvas/NodeDetails'
import {
  buildEnvelopeIndex,
  distanceToEnvelope,
  envelopesOf,
} from '../canvas/hooks/structureEnvelopes'
import type { Envelope } from '../canvas/hooks/structureEnvelopes'
import { createGraph } from '../canvas/skins/conformanceFixtures'
import { interiorNodes, toRealisticParseResult } from '../canvas/interior/interiorFixtures'
import { useCameraFlight } from './useCameraFlight'
import { usePendingFlyTo } from './usePendingFlyTo'
import { planFlight } from './flightPlan'
import type { SkinId } from '../canvas/skins/types'
import type { IVMEdge, IVMNode, Position3D } from '../../shared/types'

const store = () => useCanvasStore.getState()

const func = (id: string): IVMNode => ({
  id,
  type: 'function',
  lod: SemanticTier.Symbol,
  position: { x: 0, y: 0, z: 0 },
  metadata: { label: id, path: 'src/area/shapes.ts', complexity: 3, properties: {} },
  parentId: 'file',
})

const call = (source: string, target: string): IVMEdge => ({
  id: `${source}--calls--${target}`,
  source,
  target,
  type: 'calls',
  lod: SemanticTier.Detail,
  metadata: {},
})

/**
 * A file calls `runner` and Trio.open (top level); `runner` calls Trio.open; Trio.hidden calls its two
 * siblings; Trio.open calls the class Single, its method and a function that has no place.
 */
const nodes = [...interiorNodes, func('runner'), func('lost')]
const graph = createGraph(nodes, [
  call('file', 'runner'),
  call('file', 'Trio.open'),
  call('runner', 'Trio.open'),
  call('Trio.hidden', 'Trio.open'),
  call('Trio.hidden', 'Trio.guarded'),
  call('Trio.open', 'Single'),
  call('Trio.open', 'Single.only'),
  call('Trio.open', 'lost'),
  call('Trio.open', 'Remote.faraway'),
  call('Single.only', 'Remote.distant'),
])

const FILE_AT = { x: 0, y: 0, z: 0 }
const RUNNER_AT = { x: 30, y: 0, z: -20 }
const layout = new Map<string, Position3D>([
  ['file', FILE_AT],
  ['runner', RUNNER_AT],
  ['Single', { x: 0, y: 0, z: 40 }],
  ['Trio', { x: 40, y: 0, z: 40 }],
])
// Remote has neither a place nor an envelope
const envelopes = buildEnvelopeIndex(
  envelopesOf(
    ['Single', 'Trio'].map((id) => ({
      node: nodes.find((n) => n.id === id)!,
      position: layout.get(id)!,
    })),
    { encoding: 'methodCount', incomingEdgeCounts: new Map(), baseClassIds: new Set() }
  )
)
const envelopeOf = (id: string): Envelope => envelopes.byId.get(id)!

function Panel({ flyToNode }: { flyToNode: (id: string, position?: Position3D) => void }) {
  usePendingFlyTo(flyToNode)
  return <NodeDetails nodes={nodes} />
}

function openPanel(selected: string, flyToNode = vi.fn()) {
  act(() => store().selectNode(selected))
  render(<Panel flyToNode={flyToNode} />)
  return flyToNode
}

const clickEntry = (label: string) => fireEvent.click(screen.getByTitle(label))

/** Where the camera ends for the arguments flyToNode got */
function plan(flyToNode: ReturnType<typeof vi.fn>, skin: SkinId) {
  const [id, position] = flyToNode.mock.calls[0] as [string, Position3D | undefined]
  const view = planFlight({
    node: graph.nodes.find((n) => n.id === id),
    position,
    envelopes: store().envelopes,
    graph: store().parseResult?.graph,
    skin,
  })
  if (!view) throw new Error(`no flight to ${id}`)
  return view
}

const isInside = ({ x, y, z }: Position3D, { min, max }: Envelope) =>
  x > min.x && x < max.x && y > min.y && y < max.y && z > min.z && z < max.z

beforeEach(() => {
  store().reset()
  store().clearWorkspaceData()
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query }))
  act(() => {
    store().setParseResult(toRealisticParseResult(graph))
    store().setLayoutPositions(layout)
    store().setEnvelopes(envelopes)
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  store().reset()
  store().clearWorkspaceData()
})

describe('call navigation', () => {
  it('has no layout place for a method, as in the real city', () => {
    expect(layout.has('Trio.open')).toBe(false)
    expect(store().layoutPositions.has('Trio.open')).toBe(false)
  })

  describe('AC-1: one click selects and asks for the flight', () => {
    it('does both for an entry of "Calls", with that id', () => {
      const flyToNode = openPanel('Trio.open')
      clickEntry('Single.only')
      expect(store().selectedNodeId).toBe('Single.only')
      expect(flyToNode).toHaveBeenCalledTimes(1)
      expect(flyToNode).toHaveBeenCalledWith('Single.only', undefined)
      expect(store().pendingFlyToNodeId).toBeNull()
    })

    it('does both for an entry of "Called by"', () => {
      const flyToNode = openPanel('Trio.open')
      clickEntry('runner')
      expect(store().selectedNodeId).toBe('runner')
      expect(flyToNode).toHaveBeenCalledWith('runner', RUNNER_AT)
    })
  })

  describe('AC-2: the target is selected and the panel shows its own calls', () => {
    it('shows the callers and calls of a method target', () => {
      openPanel('Trio.open')
      clickEntry('Single.only')
      expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Single.only')
      const panel = within(screen.getByTestId('call-relationships'))
      expect(panel.getByRole('heading', { name: 'Called by (1)' })).toBeDefined()
      expect(panel.getByTitle('Trio.open')).toBeDefined()
      expect(panel.getByTitle('Remote.distant')).toBeDefined()
    })

    it('shows the calls of the methods of a class target', () => {
      openPanel('Trio.open')
      clickEntry('Single')
      expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Single')
      const panel = within(screen.getByTestId('call-relationships'))
      expect(panel.getByTitle('Remote.distant')).toBeDefined()
      expect(panel.getAllByTitle('Trio.open').length).toBeGreaterThan(0)
    })

    it('shows the calls of a function target, so that the path goes on', () => {
      openPanel('Trio.open')
      clickEntry('runner')
      expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('runner')
      expect(screen.getByText('function')).toBeDefined()
      const panel = within(screen.getByTestId('call-relationships'))
      expect(panel.getByTitle('Trio.open')).toBeDefined()
      clickEntry('file')
      expect(store().selectedNodeId).toBe('file')
    })

    it('shows the top-level calls of a file target', () => {
      openPanel('runner')
      clickEntry('file')
      expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('file')
      const panel = within(screen.getByTestId('call-relationships'))
      expect(panel.getByRole('heading', { name: 'Top-level calls (2)' })).toBeDefined()
      expect(panel.getByTitle('runner')).toBeDefined()
    })
  })

  describe.each<SkinId>(['architect', 'gardener'])(
    'AC-4, AC-6: the flight ends right (%s)',
    (skin) => {
      beforeEach(() => act(() => store().setActiveSkin(skin)))

      it('a function: outside every structure, in front of and above the function', () => {
        const flyToNode = openPanel('Trio.open')
        clickEntry('runner')
        const view = plan(flyToNode, skin)
        expect(view.target).toEqual(RUNNER_AT)
        expect(view.position.z).toBeGreaterThan(view.target.z)
        expect(view.position.y).toBeGreaterThan(view.target.y)
        for (const envelope of envelopes.byId.values()) {
          expect(distanceToEnvelope(view.position, envelope)).toBeGreaterThan(0)
        }
      })

      it('a file that makes a top-level call: outside, looking at the file', () => {
        const flyToNode = openPanel('Trio.open')
        clickEntry('file')
        expect(flyToNode).toHaveBeenCalledWith('file', FILE_AT)
        const view = plan(flyToNode, skin)
        expect(view.target).toEqual(FILE_AT)
        expect(view.position.z).toBeGreaterThan(view.target.z)
        expect(envelopes.byId.has('file')).toBe(false)
        for (const envelope of envelopes.byId.values()) {
          expect(distanceToEnvelope(view.position, envelope)).toBeGreaterThan(0)
        }
      })

      it('a class: outside the class', () => {
        const flyToNode = openPanel('Trio.open')
        clickEntry('Single')
        const view = plan(flyToNode, skin)
        expect(view.target).toEqual(layout.get('Single'))
        expect(distanceToEnvelope(view.position, envelopeOf('Single'))).toBeGreaterThan(0)
      })

      it('a method: inside its class, in front of what it looks at', () => {
        const flyToNode = openPanel('Trio.open')
        clickEntry('Single.only')
        const view = plan(flyToNode, skin)
        const box = envelopeOf('Single')
        expect(isInside(view.position, box)).toBe(true)
        expect(isInside(view.target, box)).toBe(true)
        expect(view.position.z).toBeGreaterThan(view.target.z)
        expect(isInside(view.position, envelopeOf('Trio'))).toBe(false)
      })

      it('two methods of one class: the same camera spot, a different target', () => {
        const first = openPanel('Trio.hidden')
        clickEntry('Trio.open')
        const open = plan(first, skin)
        cleanup()
        const second = openPanel('Trio.hidden')
        clickEntry('Trio.guarded')
        const guarded = plan(second, skin)
        const box = envelopeOf('Trio')
        for (const view of [open, guarded]) {
          expect(isInside(view.position, box)).toBe(true)
          expect(isInside(view.target, box)).toBe(true)
        }
        expect(guarded.target).not.toEqual(open.target)
      })

      it('the real flight puts the camera inside the class and selects the method', () => {
        renderHook(() => usePendingFlyTo(useCameraFlight().flyToNode))
        act(() => store().requestFlyToNode('Single.only'))
        expect(isInside(store().camera.position, envelopeOf('Single'))).toBe(true)
        expect(store().selectedNodeId).toBe('Single.only')
        expect(store().pendingFlyToNodeId).toBeNull()
      })
    }
  )

  it('looks at a different spot of the class in the garden than in the architect skin', () => {
    const flyToNode = openPanel('Trio.hidden')
    clickEntry('Trio.guarded')
    const architect = plan(flyToNode, 'architect')
    const gardener = plan(flyToNode, 'gardener')
    expect(gardener.target).not.toEqual(architect.target)
    expect(isInside(gardener.target, envelopeOf('Trio'))).toBe(true)
  })

  describe('AC-5: a target with no place and no envelope', () => {
    it.each(['lost', 'Remote.faraway'])('%s: no throw, request cleared, camera stays', (id) => {
      renderHook(() => usePendingFlyTo(useCameraFlight().flyToNode))
      render(<NodeDetails nodes={nodes} />)
      act(() => store().selectNode('Trio.open'))
      const before = store().camera
      expect(() => clickEntry(id)).not.toThrow()
      expect(store().pendingFlyToNodeId).toBeNull()
      expect(store().camera).toEqual(before)
      expect(store().isFlying).toBe(false)
    })
  })
})
