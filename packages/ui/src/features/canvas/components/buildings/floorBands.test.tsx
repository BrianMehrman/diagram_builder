/**
 * The floor bands on the outside of the class buildings, from a realistic parse result: the
 * methods are in the full graph only, the city is laid out from the Symbol tier (story 14-9).
 * Runs the real react-three-fiber; only the graphics card is replaced.
 */

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot } from '@react-three/fiber'
import * as THREE from 'three'
import { useMembrane } from '../../interior/membraneStore'
import { methodsByParent } from '../../interior/methodIndex'
import { interiorGraph, toRealisticParseResult } from '../../interior/interiorFixtures'
import { renderer } from '../../skins/conformanceHarness'
import { VISIBILITY_HEX } from '../../visibilityPalette'
import { useCanvasStore } from '../../store'
import { AbstractBuilding } from './AbstractBuilding'
import { BaseClassBuilding } from './BaseClassBuilding'
import { ClassBuilding } from './ClassBuilding'
import { InterfaceBuilding } from './InterfaceBuilding'
import type { IVMNode } from '../../../../shared/types'

extend(THREE as unknown as Parameters<typeof extend>[0])

vi.mock('@react-three/drei', async (importActual) => ({
  ...(await importActual<typeof import('@react-three/drei')>()),
  Text: () => <group name="text" />,
  Edges: () => <group name="edges" />,
}))

const full = toRealisticParseResult(interiorGraph).graph
const index = methodsByParent(full)
const node = (id: string) => interiorGraph.nodes.find((n) => n.id === id)!
const withCount = (id: string, methodCount: number): IVMNode => {
  const base = node(id)
  return {
    ...base,
    metadata: { ...base.metadata, properties: { ...base.metadata.properties, methodCount } },
  }
}
const position = { x: 0, y: 0, z: 0 }
const BUILDINGS = { ClassBuilding, BaseClassBuilding, AbstractBuilding, InterfaceBuilding }

/** What the palette gives, as the float colour attribute holds it */
const floats = (hex: string) => new THREE.Color(hex).toArray().map((v) => Math.fround(v))

let root: ReconcilerRoot<HTMLCanvasElement>

describe.each(Object.entries(BUILDINGS))('%s floor bands', (_name, Building) => {
  const draw = async (holder: IVMNode, methods: readonly IVMNode[] | undefined) => {
    let scene!: THREE.Scene
    await act(async () => {
      scene = root
        .render(
          <Building node={holder} position={position} graph={interiorGraph} methods={methods} />
        )
        .getState().scene
    })
    let wall: THREE.Mesh | undefined
    scene.traverse((o) => {
      if (!wall && o instanceof THREE.Mesh) wall = o
    })
    const mesh = wall!
    const geo = mesh.geometry
    geo.computeBoundingBox()
    return { mesh, geo, material: mesh.material as THREE.MeshStandardMaterial }
  }

  /** Colour of the walls on each floor, bottom to top, one colour per floor (checked) */
  const floorColours = (geo: THREE.BufferGeometry, floors: number): number[][] => {
    const pos = geo.getAttribute('position')
    const col = geo.getAttribute('color')
    const { min, max } = geo.boundingBox!
    const found: number[][][] = Array.from({ length: floors }, () => [])
    for (let t = 0; t < pos.count; t += 3) {
      const mid = (pos.getY(t) + pos.getY(t + 1) + pos.getY(t + 2)) / 3
      const floor = Math.min(
        Math.max(Math.floor(((mid - min.y) / (max.y - min.y)) * floors), 0),
        floors - 1
      )
      found[floor]!.push([col.getX(t), col.getY(t), col.getZ(t)])
    }
    return found.map((colours) => {
      expect(colours.length).toBeGreaterThan(0)
      for (const c of colours) expect(c).toEqual(colours[0])
      return colours[0]!
    })
  }

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    useMembrane.getState().clear()
    root = createRoot(document.createElement('canvas'))
    await root.configure({
      gl: renderer,
      frameloop: 'never',
      size: { width: 100, height: 100, top: 0, left: 0 },
    })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    useCanvasStore.getState().selectNode(null)
    vi.unstubAllGlobals()
  })

  it('colours the floors public, protected, private from bottom to top (AC-2, AC-4)', async () => {
    const { geo, material } = await draw(node('Trio'), index.get('Trio'))
    expect(geo.getIndex()).toBeNull()
    expect(material.vertexColors).toBe(true)
    expect(floorColours(geo, 3)).toEqual([
      floats(VISIBILITY_HEX.public),
      floats(VISIBILITY_HEX.protected),
      floats(VISIBILITY_HEX.private),
    ])
  })

  it('has the order of the rooms: the floors follow methodsByParent', async () => {
    const order = index.get('Trio')!.map((m) => m.metadata.properties?.visibility)
    expect(order).toEqual(['public', 'protected', 'private'])
  })

  it('keeps height, floors and position of the building as they were without the method nodes (AC-7)', async () => {
    const without = await draw(node('Trio'), undefined)
    const sizeWithout = without.geo.boundingBox!.clone()
    const cornersWithout = without.geo.getAttribute('position').count
    const positionWithout = without.mesh.position.clone()
    await act(async () => root.unmount())
    root = createRoot(document.createElement('canvas'))
    await root.configure({
      gl: renderer,
      frameloop: 'never',
      size: { width: 100, height: 100, top: 0, left: 0 },
    })
    const withMethods = await draw(node('Trio'), index.get('Trio'))
    expect(withMethods.geo.boundingBox!.equals(sizeWithout)).toBe(true)
    expect(withMethods.mesh.position.equals(positionWithout)).toBe(true)
    // The same floors: the same number of rows of walls (the geometry is now one without sharing)
    expect(withMethods.geo.getAttribute('position').count).toBe(cornersWithout)
  })

  it('shows the default colour on every floor when the class has no method nodes (AC-6)', async () => {
    const { geo } = await draw(node('Trio'), undefined)
    expect(floorColours(geo, 3)).toEqual(Array(3).fill(floats(VISIBILITY_HEX.public)))
  })

  it('has no bands and no vertex colours for a class without methods', async () => {
    const { geo, material } = await draw(node('Empty'), undefined)
    expect(geo.getAttribute('color')).toBeUndefined()
    expect(material.vertexColors).toBe(false)
  })

  it('keeps the floors of the node when its methodCount is lower than its method nodes', async () => {
    const { geo } = await draw(withCount('Trio', 2), index.get('Trio'))
    // two floors: the two lowest methods, public and protected
    expect(floorColours(geo, 2)).toEqual([
      floats(VISIBILITY_HEX.public),
      floats(VISIBILITY_HEX.protected),
    ])
  })

  it('keeps the floors of the node when its methodCount is higher: the floors above are default', async () => {
    const { geo } = await draw(withCount('Trio', 5), index.get('Trio'))
    expect(floorColours(geo, 5)).toEqual([
      floats(VISIBILITY_HEX.public),
      floats(VISIBILITY_HEX.protected),
      floats(VISIBILITY_HEX.private),
      floats(VISIBILITY_HEX.public),
      floats(VISIBILITY_HEX.public),
    ])
  })

  it('glows in white when selected, so that the colours of the floors keep their meaning', async () => {
    useCanvasStore.getState().selectNode('Trio')
    const { material } = await draw(node('Trio'), index.get('Trio'))
    const { r, g, b } = new THREE.Color(material.emissive)
    expect(material.emissiveIntensity).toBeGreaterThan(0)
    expect([g, b]).toEqual([r, r])
    expect(r).toBeGreaterThan(0)
  })
})
