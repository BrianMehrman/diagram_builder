/**
 * The interiors every skin must draw (story 13-14): near a class, for the structures that are
 * near and no others, one thing for each method, safe for a class without methods, from outside
 * in x-ray mode, and with clicks that reach the method and not the wall.
 *
 * The city is made as the parser makes it: the methods are in the full graph and not in the tier
 * that the city is laid out from. Like skinConformance, it counts the corners of the scene.
 */

import { act, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import * as THREE from 'three'
import { useCanvasStore } from '../store'
import { CityView } from '../layouts/city/CityView'
import { planFlight } from '../../navigation/flightPlan'
import { layoutRooms } from '../components/buildings/roomLayout'
import { methodClumps } from './gardener/plantGrowth'
import { MAX_INTERIORS } from '../interior/interiorSelection'
import {
  classWithMethods,
  interiorGraph,
  interiorNodes,
  toRealisticParseResult,
} from '../interior/interiorFixtures'
import { VISIBILITY_HEX } from '../visibilityPalette'
import { createGraph } from './conformanceFixtures'
import { MEMBRANE_REACH } from '../interior/membraneCrossFade'
import { useMembrane } from '../interior/membraneStore'
import { countCorners, drawIn, handlersOf, renderer } from './conformanceHarness'
import { skins } from './index'
import type { SceneSkin } from './types'
import type { IVMGraph, Position3D } from '../../../shared/types'

extend(THREE as unknown as Parameters<typeof extend>[0])

// Text needs a font worker in a real browser
vi.mock('@react-three/drei', async (importActual) => ({
  ...(await importActual<typeof import('@react-three/drei')>()),
  Text: ({ children }: { children?: ReactNode }) => <group name={`text ${String(children)}`} />,
  Html: () => <group name="html" />,
}))

const store = () => useCanvasStore.getState()

let root: ReconcilerRoot<HTMLCanvasElement>
let r3f: RootStore
let scene: THREE.Scene
let time = 1

/** Lets the frames run: the interiors are chosen and faded in the frame loop */
const frames = (count = 4) =>
  act(async () => {
    for (let i = 0; i < count; i++) r3f.getState().advance(time++)
  })

async function show(graph: IVMGraph, element: ReactNode = <CityView />) {
  await act(async () => store().setParseResult(toRealisticParseResult(graph)))
  const drawn = await drawIn(root, element)
  r3f = drawn.r3f
  scene = drawn.scene
  await frames()
}

async function park(position: Position3D) {
  act(() => store().setCameraPosition(position))
  await frames()
}

const box = (id: string) => store().envelopes.byId.get(id)!
const middleOf = (id: string): Position3D => {
  const { min, max } = box(id)
  return { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 }
}
const OVERVIEW = { x: 0, y: 300, z: 0 }

const withoutNode = (id: string) =>
  createGraph(
    interiorGraph.nodes.filter((node) => node.id !== id),
    []
  )

describe.each(Object.values(skins))('interiors: $id', (skin: SceneSkin) => {
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    time = 1
    store().reset()
    useMembrane.getState().clear()
    store().setActiveSkin(skin.id)
    store().setCameraPosition(OVERVIEW)
    root = createRoot(document.createElement('canvas'))
    await root.configure({
      gl: renderer,
      frameloop: 'never',
      size: { width: 100, height: 100, top: 0, left: 0 },
    })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    store().clearWorkspaceData()
    store().reset()
    useMembrane.getState().clear()
    vi.unstubAllGlobals()
  })

  const corners = () => countCorners(scene)

  describe('near a class', () => {
    it('draws an interior when the camera is inside, and none from high above', async () => {
      await show(interiorGraph)
      const far = corners()
      await park(middleOf('Trio'))
      expect(corners()).toBeGreaterThan(far)
      await park(OVERVIEW)
      expect(corners()).toBe(far)
    })

    it('starts to show it before the camera is at the surface, and not beyond the reach', async () => {
      await show(interiorGraph)
      const far = corners()
      const { max } = box('Trio')
      const at = (distance: number) => ({ ...middleOf('Trio'), z: max.z + distance })
      await park(at(MEMBRANE_REACH + 1))
      expect(corners()).toBe(far)
      await park(at(MEMBRANE_REACH / 2))
      expect(corners()).toBeGreaterThan(far)
    })

    it.each(['Trio.open', 'Trio.guarded', 'Trio.hidden'])(
      'draws something for the method %s',
      async (id) => {
        await show(interiorGraph)
        await park(middleOf('Trio'))
        const all = corners()
        await show(withoutNode(id))
        await park(middleOf('Trio'))
        expect(corners()).toBeLessThan(all)
      }
    )

    it('draws nothing more for a class with methods than for one without, from far away', async () => {
      await show(interiorGraph)
      const far = corners()
      await show(withoutNode('Trio.open'))
      expect(corners()).toBe(far)
    })

    it('draws the interior of the near class only, not of the whole city', async () => {
      await show(interiorGraph)
      // The remote class is far from the one the camera is in
      const [here, there] = [middleOf('Trio'), middleOf('Remote')]
      expect(Math.hypot(here.x - there.x, here.z - there.z)).toBeGreaterThan(MEMBRANE_REACH * 3)
      await park(here)
      const all = corners()
      await show(withoutNode('Remote.faraway'))
      await park(here)
      expect(corners()).toBe(all)
    })

    it('never draws more interiors than the maximum, in a crowded city', async () => {
      const crowd = Array.from({ length: 40 }, (_, i) => ({
        ...interiorGraph.nodes.find(({ id }) => id === 'Single')!,
        id: `Crowd${i}`,
        parentId: 'file',
      }))
      const methods = crowd.map((holder) => ({
        ...interiorGraph.nodes.find(({ id }) => id === 'Single.only')!,
        id: `${holder.id}.m`,
        parentId: holder.id,
      }))
      await show(createGraph([...interiorGraph.nodes, ...crowd, ...methods], []))
      store().toggleXRay()
      await park(middleOf('Trio'))
      const { shown } = useMembrane.getState()
      expect(shown.size).toBeGreaterThan(0)
      expect(shown.size).toBeLessThanOrEqual(MAX_INTERIORS)
    })
  })

  describe('a class without methods', () => {
    it('has an interior that is safe to be inside of', async () => {
      await show(interiorGraph)
      const far = corners()
      await park(middleOf('Empty'))
      expect(useMembrane.getState().shown.has('Empty')).toBe(true)
      expect(corners()).toBeGreaterThanOrEqual(far)
    })
  })

  describe('a class with thousands of methods', () => {
    /** What can be clicked inside the interior, and what its texts say */
    async function insideOf(count: number) {
      const many = Array.from({ length: count }, (_, i) => ({ name: `m${i}` }))
      await show(createGraph([...interiorNodes, ...classWithMethods('Huge', many)], []))
      const { min, max } = box('Huge')
      await park({ x: (min.x + max.x) / 2, y: min.y + 1, z: (min.z + max.z) / 2 })
      let clickable = 0
      const texts: string[] = []
      const tops: number[] = []
      scene.updateMatrixWorld(true)
      scene.traverse((object) => {
        if (!object.name.endsWith('-interior')) return
        if (Math.abs(object.position.x - (min.x + max.x) / 2) > 1e-6) return
        if (Math.abs(object.position.z - (min.z + max.z) / 2) > 1e-6) return
        object.traverse((child) => {
          if (handlersOf(child)?.onClick) {
            clickable++
            tops.push(child.getWorldPosition(new THREE.Vector3()).y)
          }
          if (child.name.startsWith('text +')) {
            texts.push(child.name)
            expect(child.getWorldPosition(new THREE.Vector3()).y).toBeGreaterThan(Math.max(...tops))
          }
        })
      })
      return { clickable, texts, tops, height: max.y - min.y }
    }

    it('draws 100 rooms or clusters, and one marker for the rest', async () => {
      const { clickable, texts, tops, height } = await insideOf(5000)
      expect(clickable).toBe(100)
      expect(texts).toEqual(['text +4,900 methods'])
      if (skin.id === 'architect') {
        // Each room is on the floor of its own band, not spread over the building
        expect(Math.max(...tops)).toBeLessThan((height / 5000) * 101)
      }
    })

    it('draws all of 100 methods, and no marker', async () => {
      const { clickable, texts } = await insideOf(100)
      expect(clickable).toBe(100)
      expect(texts).toEqual([])
    })
  })

  describe('the colours of the methods', () => {
    /** One method of each kind; the last has no visibility at all */
    const kinds = classWithMethods('Kinds', [
      { name: 'constructor' },
      { name: 'helper', isStatic: true },
      { name: 'open' },
      { name: 'guarded', visibility: 'protected' },
      { name: 'hidden', visibility: 'private' },
      { name: 'bare' },
    ]).map((node) => {
      if (node.id !== 'Kinds.bare') return node
      const properties = { ...node.metadata.properties }
      delete properties.visibility
      return { ...node, metadata: { ...node.metadata, properties } }
    })
    const withKinds = () => createGraph([...interiorNodes, ...kinds], [])

    /** The colours in the interior of Kinds (here a material still holds the hex it was given) */
    function interiorColors(): number[] {
      const { min, max } = box('Kinds')
      const [x, z] = [(min.x + max.x) / 2, (min.z + max.z) / 2]
      const colors = new Set<number>()
      scene.traverse((object) => {
        if (!object.name.endsWith('-interior')) return
        if (Math.abs(object.position.x - x) > 1e-6 || Math.abs(object.position.z - z) > 1e-6) return
        object.traverse((child) => {
          const { material } = child as THREE.Mesh
          for (const one of Array.isArray(material) ? material : [material]) {
            const color = (one as { color?: THREE.ColorRepresentation } | undefined)?.color
            if (color !== undefined) colors.add(new THREE.Color(color).getHex())
          }
        })
      })
      return [...colors]
    }

    it.each(['constructor', 'static', 'public', 'protected', 'private'] as const)(
      'draws a %s method in the colour of the palette',
      async (kind) => {
        await show(withKinds())
        await park(middleOf('Kinds'))
        expect(useMembrane.getState().shown.has('Kinds')).toBe(true)
        expect(interiorColors()).toContain(new THREE.Color(VISIBILITY_HEX[kind]).getHex())
      }
    )
  })

  describe('an interface with methods', () => {
    // The parser makes method nodes for classes only: an interface keeps the names of its methods
    const single = interiorGraph.nodes.find(({ id }) => id === 'Single')!
    const NAMES = ['area', 'perimeter', 'area']
    const shapeWith = (properties: Record<string, unknown>) => ({
      ...single,
      id: 'Shape',
      type: 'interface' as const,
      metadata: { ...single.metadata, label: 'Shape', properties },
    })
    const shape = shapeWith({ methodCount: 3, methods: NAMES })
    const withShape = (node = shape) => createGraph([...interiorGraph.nodes, node], [])

    /** What the interior of Shape draws that can be clicked: a room or a cluster of leaves */
    function clickablesOfShape() {
      const { min, max } = box('Shape')
      const [x, z] = [(min.x + max.x) / 2, (min.z + max.z) / 2]
      const found: THREE.Object3D[] = []
      scene.traverse((object) => {
        if (!object.name.endsWith('-interior')) return
        if (Math.abs(object.position.x - x) > 1e-6 || Math.abs(object.position.z - z) > 1e-6) return
        object.traverse((child) => {
          if (handlersOf(child)?.onClick) found.push(child)
        })
      })
      return found
    }

    it('draws one room or cluster for each name, overloads too, near and in x-ray', async () => {
      await show(withShape())
      await park(middleOf('Shape'))
      expect(useMembrane.getState().shown.has('Shape')).toBe(true)
      expect(clickablesOfShape()).toHaveLength(3)
      act(() => store().toggleXRay())
      await frames()
      expect(clickablesOfShape()).toHaveLength(3)
    })

    it('draws them where a class with as many methods has them', async () => {
      await show(withShape())
      await park(middleOf('Shape'))
      const { min, max } = box('Shape')
      const size = { width: max.x - min.x, height: max.y - min.y, depth: max.z - min.z }
      const expected =
        skin.id === 'architect'
          ? layoutRooms(3, size).map(({ position: { x, y, z } }) => [x, y, z])
          : methodClumps(shape, size, 3, interiorGraph.metadata.rootPath).map(({ center }) => [
              ...center,
            ])
      const places = clickablesOfShape().map((object) => {
        // A room or a cluster is a mesh in a group at the place of the method
        const place = object.parent!.position
        return [place.x, place.y, place.z]
      })
      for (const [x, y, z] of expected) {
        expect(places.some((p) => p[0] === x && p[1] === y && p[2] === z)).toBe(true)
      }
    })

    it('gives all of them to the interface: click, double-click and hover name no other id', async () => {
      await show(withShape())
      await park(middleOf('Shape'))
      const rooms = clickablesOfShape()
      expect(rooms).toHaveLength(3)
      for (const room of rooms) {
        const event = { stopPropagation: () => {}, delta: 0 }
        act(() => handlersOf(room)?.onPointerOver?.(event))
        expect(store().hoveredNodeId).toBe('Shape')
        act(() => handlersOf(room)?.onPointerOut?.(event))
        expect(store().hoveredNodeId).toBeNull()
        act(() => handlersOf(room)?.onClick?.(event))
        expect(store().selectedNodeId).toBe('Shape')
        act(() => store().selectNode(null))
        act(() => handlersOf(room)?.onDoubleClick?.(event))
        expect(store().pendingFlyToNodeId).toBe('Shape')
        act(() => store().requestFlyToNode(null))
      }
    })

    it('does not mark any of its rooms when the interface is selected', async () => {
      await show(withShape())
      await park(middleOf('Shape'))
      const before = corners()
      act(() => store().selectNode('Shape'))
      await frames()
      expect(clickablesOfShape()).toHaveLength(3)
      expect(corners()).toBe(before)
    })

    it('draws the same number when the count and the names differ, and nothing breaks', async () => {
      await show(withShape(shapeWith({ methodCount: 5, methods: ['a', 'b'] })))
      await park(middleOf('Shape'))
      // Rooms follow the names; leaves can only grow where the tree has clumps
      expect(clickablesOfShape()).toHaveLength(2)
      await show(withShape(shapeWith({ methodCount: 1, methods: ['a', 'b', 'c'] })))
      await park(middleOf('Shape'))
      expect(clickablesOfShape().length).toBeGreaterThan(0)
    })

    it('has no interior when the names are missing, inside or in x-ray', async () => {
      await show(withShape(shapeWith({ methodCount: 3 })))
      await park(middleOf('Shape'))
      expect(useMembrane.getState().shown.has('Shape')).toBe(false)
      act(() => store().toggleXRay())
      await frames()
      expect(useMembrane.getState().shown.has('Shape')).toBe(false)
      expect(corners()).toBeGreaterThan(0)
    })

    it('does not move or resize the building, whatever the names are', async () => {
      await show(withShape(shapeWith({ methodCount: 3 })))
      const without = box('Shape')
      await show(withShape())
      expect(box('Shape')).toEqual(without)
      await show(withShape(shapeWith({ methodCount: 3, methods: ['a'] })))
      expect(box('Shape')).toEqual(without)
    })
  })

  describe('x-ray', () => {
    it('shows the interiors from outside, which it does not without x-ray', async () => {
      await show(interiorGraph)
      const outside = { ...middleOf('Trio'), z: box('Trio').max.z + MEMBRANE_REACH * 3 }
      await park(outside)
      const plain = corners()
      act(() => store().toggleXRay())
      await frames()
      expect(corners()).toBeGreaterThan(plain)
    })

    it.each(['Trio.open', 'Trio.hidden'])('shows the method %s from outside', async (id) => {
      store().toggleXRay()
      await show(interiorGraph)
      const outside = { ...middleOf('Trio'), z: box('Trio').max.z + MEMBRANE_REACH * 3 }
      await park(outside)
      const all = corners()
      await show(withoutNode(id))
      await park(outside)
      expect(corners()).toBeLessThan(all)
    })

    it('takes the interiors away again when x-ray is turned off', async () => {
      await show(interiorGraph)
      const outside = { ...middleOf('Trio'), z: box('Trio').max.z + MEMBRANE_REACH * 3 }
      await park(outside)
      const plain = corners()
      act(() => store().toggleXRay())
      await frames()
      act(() => store().toggleXRay())
      await frames()
      expect(corners()).toBe(plain)
    })
  })

  describe('crossing the membrane', () => {
    it('fades in as the camera comes nearer, in small steps that never go back', async () => {
      await show(interiorGraph)
      const { max } = box('Trio')
      const seen: number[] = []
      for (let d = MEMBRANE_REACH + 1; d >= -1; d -= 0.1) {
        await park({ ...middleOf('Trio'), z: max.z + Math.max(d, 0) })
        seen.push(useMembrane.getState().fades.get('Trio')?.interior ?? 0)
      }
      expect(seen[0]).toBe(0)
      expect(seen[seen.length - 1]).toBe(1)
      for (let i = 1; i < seen.length; i++) {
        expect(seen[i]!).toBeGreaterThanOrEqual(seen[i - 1]!)
        expect(seen[i]! - seen[i - 1]!).toBeLessThan(0.2)
      }
    })

    it('does not write the store again while nothing has changed', async () => {
      await show(interiorGraph)
      await park(middleOf('Trio'))
      const writes = vi.fn()
      const stop = useMembrane.subscribe(writes)
      await frames(10)
      stop()
      expect(writes).not.toHaveBeenCalled()
    })
  })

  describe('clicks', () => {
    /** The first thing with a click handler on a line toward a point, as the pointer meets it */
    function clickToward(from: Position3D, to: Position3D) {
      scene.updateMatrixWorld(true)
      const direction = new THREE.Vector3(to.x - from.x, to.y - from.y, to.z - from.z).normalize()
      const ray = new THREE.Raycaster(new THREE.Vector3(from.x, from.y, from.z), direction)
      ray.camera = new THREE.PerspectiveCamera()
      for (const hit of ray.intersectObject(scene, true)) {
        let target: THREE.Object3D | null = hit.object
        while (target && !handlersOf(target)?.onClick) target = target.parent
        if (!target) continue
        act(() => handlersOf(target!)?.onClick?.({ ...hit, stopPropagation: () => {}, delta: 0 }))
        return
      }
    }

    /** Where the method is in the structure: the room or the cluster of leaves */
    const placeOf = (id: string): Position3D => {
      const method = interiorGraph.nodes.find((node) => node.id === id)!
      return planFlight({
        node: method,
        position: undefined,
        envelopes: store().envelopes,
        graph: interiorGraph,
        skin: skin.id,
      })!.target
    }

    it.each(['Trio.open', 'Trio.guarded', 'Trio.hidden'])(
      'from outside, near: a click on the place of %s picks the method, and not the wall',
      async (id) => {
        await show(interiorGraph)
        const place = placeOf(id)
        const outside = { ...place, z: box('Trio').max.z + 1 }
        await park(outside)
        clickToward(outside, place)
        expect(store().selectedNodeId).toMatch(/^Trio\./)
      }
    )

    it('a double-click on a method inside its class asks for a flight to that method', async () => {
      await show(interiorGraph)
      await park(middleOf('Single'))
      const doubles: THREE.Object3D[] = []
      scene.traverse((object) => {
        if (handlersOf(object)?.onDoubleClick) doubles.push(object)
      })
      const asked = new Set<string | null>()
      for (const object of doubles) {
        act(() =>
          handlersOf(object)?.onDoubleClick?.({
            stopPropagation: () => {},
            delta: 0,
            instanceId: 0,
          })
        )
        asked.add(store().pendingFlyToNodeId)
        act(() => store().requestFlyToNode(null))
      }
      expect(asked).toContain('Single.only')
    })

    it('from outside in x-ray mode: a click picks a method too', async () => {
      store().toggleXRay()
      await show(interiorGraph)
      const place = placeOf('Trio.guarded')
      const outside = { ...place, z: box('Trio').max.z + MEMBRANE_REACH * 2 }
      await park(outside)
      clickToward(outside, place)
      expect(store().selectedNodeId).toMatch(/^Trio\./)
    })

    it('from far away: a click on a building still picks the class', async () => {
      await show(interiorGraph)
      const middle = middleOf('Trio')
      const above = { ...middle, y: box('Trio').max.y + 50 }
      await park(above)
      clickToward(above, middle)
      expect(store().selectedNodeId).toBe('Trio')
    })
  })

  describe('switching skins inside a building', () => {
    it('still shows the interior in the other skin', async () => {
      const other = skin.id === 'architect' ? 'gardener' : 'architect'
      await show(interiorGraph)
      const far = corners()
      await park(middleOf('Trio'))
      const inside = corners()
      expect(inside).toBeGreaterThan(far)
      await act(async () => store().setActiveSkin(other))
      await frames()
      const farOther = (() => corners())()
      expect(useMembrane.getState().shown.has('Trio')).toBe(true)
      await park(OVERVIEW)
      const overviewOther = corners()
      expect(farOther).toBeGreaterThan(overviewOther)
      await act(async () => store().setActiveSkin(skin.id))
      await park(middleOf('Trio'))
      expect(corners()).toBe(inside)
    })
  })
})
