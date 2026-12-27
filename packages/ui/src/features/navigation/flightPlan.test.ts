import { describe, it, expect } from 'vitest'
import { planFlight } from './flightPlan'
import { deriveViewMode } from '../canvas/hooks/deriveViewMode'
import { buildEnvelopeIndex, envelopesOf } from '../canvas/hooks/structureEnvelopes'
import { layoutRooms } from '../canvas/components/buildings/roomLayout'
import { classWithMethods, interiorGraph } from '../canvas/interior/interiorFixtures'
import { methodClumps } from '../canvas/skins/gardener/plantGrowth'
import { createGraph } from '../canvas/skins/conformanceFixtures'
import type { IVMNode } from '../../shared/types'

/** The envelopes of the three classes of the fixture, 20 units apart on a line */
const holders = ['Single', 'Trio', 'Empty'].map(
  (id) => interiorGraph.nodes.find((n) => n.id === id)!
)
const eight = classWithMethods(
  'Eight',
  Array.from({ length: 8 }, (_, i) => ({ name: `m${i}` }))
)
const graph = createGraph([...interiorGraph.nodes, ...eight], [])
const envelopes = buildEnvelopeIndex(
  envelopesOf(
    [...holders, eight[0]!].map((node, i) => ({ node, position: { x: i * 20, y: 0, z: 0 } })),
    { encoding: 'methodCount', incomingEdgeCounts: new Map(), baseClassIds: new Set() }
  )
)
const byId = (id: string): IVMNode => graph.nodes.find((n) => n.id === id)!
const plan = (id: string, skin: 'architect' | 'gardener' = 'architect') =>
  planFlight({ node: byId(id), position: undefined, envelopes, graph, skin })!

describe('planFlight', () => {
  it('stays outside for a file, a class or a function: 5 up and 10 in front', () => {
    const view = planFlight({
      node: byId('Trio'),
      position: { x: 10, y: 0, z: 20 },
      envelopes,
      graph,
      skin: 'architect',
    })
    expect(view?.position).toEqual({ x: 10, y: 5, z: 30 })
    expect(view?.target).toEqual({ x: 10, y: 0, z: 20 })
    expect(deriveViewMode(view!.position, envelopes)).toBe('city')
  })

  it('ends inside the class that holds the method, whatever position anybody gives', () => {
    for (const id of ['Single.only', 'Trio.open', 'Eight.m7']) {
      const view = planFlight({
        node: byId(id),
        position: { x: 500, y: 500, z: 500 },
        envelopes,
        graph,
        skin: 'architect',
      })
      expect(deriveViewMode(view!.position, envelopes)).not.toBe('city')
    }
  })

  describe('architect: in front of the room of the method', () => {
    it('looks at the middle of the room, with the camera in front of it and not in it', () => {
      for (const [id, holder, index, count] of [
        ['Single.only', 'Single', 0, 1],
        ['Eight.m0', 'Eight', 0, 8],
        ['Eight.m5', 'Eight', 5, 8],
        ['Eight.m7', 'Eight', 7, 8],
      ] as const) {
        const box = envelopes.byId.get(holder)!
        const size = {
          width: box.max.x - box.min.x,
          height: box.max.y - box.min.y,
          depth: box.max.z - box.min.z,
        }
        const room = layoutRooms(count, size)[index]!
        const middleX = (box.min.x + box.max.x) / 2
        const middleZ = (box.min.z + box.max.z) / 2
        const view = plan(id)
        expect(view.target.x).toBeCloseTo(middleX + room.position.x)
        expect(view.target.y).toBeCloseTo(box.min.y + room.position.y)
        expect(view.target.z).toBeCloseTo(middleZ + room.position.z)
        // Level with the room, in front of its front face, and inside the walls
        expect(view.position.y).toBeCloseTo(view.target.y)
        const roomFront = middleZ + room.position.z + room.size.depth / 2
        expect(view.position.z).toBeGreaterThan(roomFront + 1)
        expect(view.position.z).toBeLessThan(box.max.z)
      }
    })

    it('looks at different rooms for different methods of one class', () => {
      const heights = ['Trio.open', 'Trio.guarded', 'Trio.hidden'].map((id) => plan(id).target.y)
      expect(heights[0]).toBeLessThan(heights[1]!)
      expect(heights[1]).toBeLessThan(heights[2]!)
    })

    it('follows the order of the floors, not the order in the graph', () => {
      // `hidden` (private) comes first in the graph, but is on the top floor
      const order = interiorGraph.nodes.filter((n) => n.parentId === 'Trio').map((n) => n.id)
      expect(order[0]).toBe('Trio.hidden')
      expect(plan('Trio.hidden').target.y).toBeGreaterThan(plan('Trio.open').target.y)
    })
  })

  describe('gardener: in front of the cluster of leaves of the method', () => {
    it('looks at the middle of the cluster that the tree grows for the method', () => {
      const box = envelopes.byId.get('Eight')!
      const clumps = methodClumps(
        byId('Eight'),
        { width: box.max.x - box.min.x, height: box.max.y - box.min.y },
        8,
        graph.metadata.rootPath
      )
      const view = plan('Eight.m3', 'gardener')
      const [x, y, z] = clumps[3]!.center
      expect(view.target.x).toBeCloseTo((box.min.x + box.max.x) / 2 + x)
      expect(view.target.y).toBeCloseTo(box.min.y + y)
      expect(view.target.z).toBeCloseTo((box.min.z + box.max.z) / 2 + z)
      expect(deriveViewMode(view.position, envelopes)).not.toBe('city')
    })
  })

  it('looks at the middle when the method is not in the graph', () => {
    const lost: IVMNode = { ...byId('Trio.open'), id: 'lost', parentId: 'Trio' }
    const view = planFlight({
      node: lost,
      position: undefined,
      envelopes,
      graph,
      skin: 'architect',
    })
    const box = envelopes.byId.get('Trio')!
    expect(view?.target.y).toBeCloseTo((box.min.y + box.max.y) / 2)
    expect(deriveViewMode(view!.position, envelopes)).not.toBe('city')
  })

  it('flies to the position it is given when the container has no envelope', () => {
    const orphan: IVMNode = { ...byId('Trio.open'), parentId: 'Elsewhere' }
    const view = planFlight({
      node: orphan,
      position: { x: 40, y: 0, z: 40 },
      envelopes,
      graph,
      skin: 'architect',
    })
    expect(view?.position).toEqual({ x: 40, y: 5, z: 50 })
    expect(view?.target).toEqual({ x: 40, y: 0, z: 40 })
  })

  it('has nowhere to go for a node without any place', () => {
    expect(
      planFlight({ node: byId('Trio'), position: undefined, envelopes, graph, skin: 'architect' })
    ).toBeNull()
  })

  it('treats an unknown node like any other place', () => {
    const view = planFlight({
      node: undefined,
      position: { x: 1, y: 2, z: 3 },
      envelopes,
      graph,
      skin: 'gardener',
    })
    expect(view?.position).toEqual({ x: 1, y: 7, z: 13 })
  })
})
