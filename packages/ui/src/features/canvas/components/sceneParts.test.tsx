/**
 * Small parts of the scene, drawn by the real react-three-fiber with only the graphics card replaced
 */

import { act, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot } from '@react-three/fiber'
import * as THREE from 'three'
import type { IVMEdge, IVMNode } from '../../../shared/types'
import SpatialAvatar from '../../collaboration/SpatialAvatar'
import { drawIn, renderer } from '../skins/conformanceHarness'
import { useCanvasStore } from '../store'
import { createBuildingElement } from '../views/BuildingFactory'
import { createInfrastructureElement } from '../views/InfrastructureFactory'
import { GroundShadow } from './GroundShadow'
import { OverheadWire } from './OverheadWire'
import { RooftopGarden } from './buildings'

extend(THREE as unknown as Parameters<typeof extend>[0])

vi.mock('./labels/LabelText', () => ({
  LabelText: ({ children }: { children: string }) => <group name={`text:${children}`} />,
}))

const store = () => useCanvasStore.getState()
const from = { x: 0, y: 0, z: 0 }
const to = { x: 10, y: 0, z: 4 }

const node = (id: string, type: IVMNode['type'], properties = {}): IVMNode => ({
  id,
  type,
  lod: 3,
  position: from,
  metadata: { label: id, path: `${id}.ts`, properties },
})

describe('parts of the scene', () => {
  let root: ReconcilerRoot<HTMLCanvasElement>

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    store().reset()
    store().setLodLevel(3)
    root = createRoot(document.createElement('canvas'))
    await root.configure({
      gl: renderer,
      frameloop: 'never',
      size: { width: 800, height: 600, top: 0, left: 0 },
    })
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    store().reset()
    vi.unstubAllGlobals()
  })

  const draw = async (element: ReactNode) => {
    const { scene } = await drawIn(root, element)
    scene.updateMatrixWorld(true)
    const all: THREE.Object3D[] = []
    scene.traverse((object) => all.push(object))
    return {
      meshes: all.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh),
      lines: all.filter((o): o is THREE.Line => o instanceof THREE.Line),
      texts: all.flatMap((o) => (o.name.startsWith('text:') ? [o.name.slice(5)] : [])),
    }
  }
  const boxOf = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object)

  describe('an overhead wire', () => {
    const wire = (edgeType: string) => (
      <OverheadWire
        sourcePosition={from}
        targetPosition={to}
        sourceHeight={3}
        targetHeight={5}
        edgeType={edgeType}
      />
    )

    it('goes from roof to roof, over both, with an arrow in its color at the target', async () => {
      const { lines, meshes } = await draw(wire('calls'))
      const places = lines[0]!.geometry.getAttribute('position')
      expect(places.getY(0)).toBeCloseTo(3)
      expect(places.getY(places.count - 1)).toBeCloseTo(5)
      expect(boxOf(lines[0]!).max.y).toBeGreaterThan(5)

      const arrow = meshes[0]!
      expect(arrow.position.distanceTo(new THREE.Vector3(to.x, 5, to.z))).toBeLessThan(0.5)
      // It comes down on the roof, away from the source
      const direction = new THREE.Vector3(0, 1, 0).applyQuaternion(arrow.quaternion)
      expect(direction.y).toBeLessThan(0)
      expect(direction.x).toBeGreaterThan(0)
      const color = (object: THREE.Mesh | THREE.Line) =>
        (object.material as THREE.LineBasicMaterial).color.getHexString()
      expect(color(arrow)).toBe(color(lines[0]!))
    })

    it('is dashed for composition only, and gone from far away', async () => {
      const isDashed = async (type: string) =>
        (await draw(wire(type))).lines[0]!.material instanceof THREE.LineDashedMaterial
      expect(await isDashed('composes')).toBe(true)
      expect(await isDashed('calls')).toBe(false)
      act(() => store().setLodLevel(1))
      expect((await draw(wire('calls'))).lines).toHaveLength(0)
    })
  })

  it('a ground shadow lies flat between both ends, and is solid on the transit map', async () => {
    const edge: IVMEdge = { id: 'e', source: 'a', target: 'b', type: 'calls', lod: 1, metadata: {} }
    const shadow = <GroundShadow edge={edge} sourcePosition={from} targetPosition={to} />
    const opacity = (line: THREE.Line) => (line.material as THREE.Material).opacity

    const [line] = (await draw(shadow)).lines
    const { min, max } = boxOf(line!)
    expect([min.x, max.x, min.z, max.z]).toEqual([0, 10, 0, 4])
    expect(max.y).toBeCloseTo(min.y)
    expect(max.y).toBeLessThan(0.1)
    expect(opacity(line!)).toBeLessThan(1)

    act(() => store().toggleTransitMapMode())
    expect(opacity((await draw(shadow)).lines[0]!)).toBe(1)
  })

  it.each([4, 20])('nested types stand on a roof of %i, each smaller', async (height) => {
    const chain = ['parent', 'a', 'b', 'c', 'd']
    const nestedMap = new Map(
      chain.slice(0, -1).map((id, i) => [id, [node(chain[i + 1]!, 'class')]])
    )
    const { meshes, texts } = await draw(
      <RooftopGarden
        parentNode={node('parent', 'class')}
        parentWidth={5}
        parentHeight={height}
        nestedMap={nestedMap}
      />
    )
    const boxes = meshes.map(boxOf)
    expect(boxes).toHaveLength(3)
    boxes.forEach((box, i) => {
      const below = boxes[i - 1]
      expect(box.min.y).toBeGreaterThanOrEqual((below?.max.y ?? height) - 1e-6)
      expect(box.max.x - box.min.x).toBeLessThan(below ? below.max.x - below.min.x : 5)
    })
    // The fourth level has no room: it is counted
    expect(texts).toEqual(['+1'])
  })

  it('a collaborator is shown by name and color where they are, fainter when away', async () => {
    const user = { id: 'bob', username: 'Bob', color: '#ff0000', position: { x: 1, y: 2, z: 3 } }
    const avatar = (isActive: boolean) => (
      <SpatialAvatar user={{ ...user, isActive, lastSeen: 0 } as never} />
    )
    const here = await draw(avatar(true))
    const body = here.meshes[0]!
    const material = () => body.material as THREE.MeshStandardMaterial
    expect(here.texts).toEqual(['Bob'])
    expect(body.getWorldPosition(new THREE.Vector3()).toArray()).toEqual([1, 2, 3])
    expect(new THREE.Color(material().color).getHexString()).toBe('ff0000')
    expect(material().opacity).toBe(1)

    const away = await draw(avatar(false))
    expect(material().opacity).toBeLessThan(1)
    expect(away.meshes.length).toBeLessThan(here.meshes.length)
  })
})

describe('which building stands for a node', () => {
  const graph = { nodes: [], edges: [] } as never
  const nameOf = (element: React.JSX.Element | null) => (element?.type as { name?: string })?.name

  it.each([
    ['class', {}, 'ClassBuilding'],
    ['class', { isAbstract: true }, 'AbstractBuilding'],
    ['function', {}, 'FunctionShop'],
    ['interface', {}, 'InterfaceBuilding'],
    ['variable', {}, 'VariableCrate'],
    ['enum', {}, 'EnumCrate'],
    ['namespace', {}, 'Building'],
  ] as const)('%s %j: %s', (type, properties, name) => {
    const element = createBuildingElement(
      node('n', type, properties),
      from,
      new Map(),
      new Map(),
      graph
    )
    expect(nameOf(element)).toBe(name)
  })

  it('a class with a type inside gets a garden on its roof', () => {
    const inside = new Map([['n', [node('inner', 'class')]]])
    const element = createBuildingElement(node('n', 'class'), from, inside, new Map(), graph)
    const parts = (element.props as { children: React.JSX.Element[] }).children
    expect(parts.map(nameOf)).toEqual(['ClassBuilding', 'RooftopGarden'])
  })

  it('a class that others extend is a base class', () => {
    const element = createBuildingElement(
      node('n', 'class'),
      from,
      new Map(),
      new Map(),
      graph,
      undefined,
      new Set(['n'])
    )
    expect(nameOf(element)).toBe('BaseClassBuilding')
  })

  it.each([
    ['database', 'Harbor'],
    ['api', 'Airport'],
    ['queue', 'PowerStation'],
    ['cache', 'WaterTower'],
    ['auth', 'CityGate'],
    ['logging', 'MunicipalBuilding'],
    ['filesystem', 'MunicipalBuilding'],
  ])('an outside %s is a %s', (infrastructureType, name) => {
    const element = createInfrastructureElement(node('n', 'file', { infrastructureType }), from)
    expect(nameOf(element)).toBe(name)
  })
})
