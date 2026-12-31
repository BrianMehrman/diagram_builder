/**
 * What a selected method does to the edges above the ground (14-6): its calls are cyan and full,
 * the others faint, in both skins. The city is drawn from the Symbol tier with aggregated edges;
 * the methods and the raw calls are only in the full graph (see callHighlightFixtures).
 */

import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import * as THREE from 'three'
import { renderHook } from '@testing-library/react'
import { useCanvasStore } from '../store'
import { useEdgeFilterStore } from '../edgeFilterStore'
import { CityView } from '../layouts/city/CityView'
import { useOverheadEdges } from '../layouts/city/useOverheadEdges'
import { useMembrane } from '../interior/membraneStore'
import { CALL_HIGHLIGHT_COLOR, DIMMED_OPACITY, HIGHLIGHT_OPACITY } from '../views/wireUtils'
import { drawnCalls, symbolGraph, toCallParseResult } from './callHighlightFixtures'
import { drawIn, renderer } from './conformanceHarness'
import { skins } from './index'
import type { SceneSkin } from './types'

extend(THREE as unknown as Parameters<typeof extend>[0])

const grown = vi.hoisted(() => ({ count: 0 }))
vi.mock('./gardener/edgeCurves', async (importActual) => {
  const actual = await importActual<typeof import('./gardener/edgeCurves')>()
  return {
    ...actual,
    growVine: (...args: Parameters<typeof actual.growVine>) => {
      grown.count++
      return actual.growVine(...args)
    },
  }
})

vi.mock('@react-three/drei', async (importActual) => ({
  ...(await importActual<typeof import('@react-three/drei')>()),
  Text: () => <group name="text" />,
  Html: () => <group name="html" />,
}))

const store = () => useCanvasStore.getState()
const CYAN = CALL_HIGHLIGHT_COLOR.slice(1)

interface Look {
  color: string
  opacity: number
}

let root: ReconcilerRoot<HTMLCanvasElement>
let r3f: RootStore
let scene: THREE.Scene
let time = 1

/** An architect wire has its arrow beside it; a ground shadow has none */
const hasArrow = (line: THREE.Object3D) =>
  line.parent?.children.some((sibling) => (sibling as THREE.Mesh).geometry?.type === 'ConeGeometry')

/** The look of each wire (architect) or vine (gardener): one per line, ground paths left out */
function wires(): Look[] {
  const found: Look[] = []
  scene.traverseVisible((object) => {
    const { material } = object as Partial<THREE.Line>
    if (!material || Array.isArray(material)) return
    const isWire = object.type === 'Line' && hasArrow(object)
    const isVine =
      object.type === 'LineSegments2' && (material as { linewidth?: number }).linewidth === 1.8
    if (!isWire && !isVine) return
    const { color, opacity } = material as THREE.LineBasicMaterial
    found.push({ color: new THREE.Color(color).getHexString(), opacity })
  })
  return found
}

type State = 'highlighted' | 'dimmed' | 'default'
/** Which states the skin shows. A skin may draw many lines of one state as one. */
function states(looks: Look[]): State[] {
  const of = ({ color, opacity }: Look): State =>
    color === CYAN ? 'highlighted' : opacity === DIMMED_OPACITY ? 'dimmed' : 'default'
  return [...new Set(looks.map(of))].sort()
}

async function drawWithSelection(id: string | null) {
  act(() => store().selectNode(id))
  await act(async () => {
    for (let i = 0; i < 4; i++) r3f.getState().advance(time++)
  })
  return wires()
}

/** What each skin showed for the selected method, for the test that compares them */
const shownBySkin = new Map<string, State[]>()

describe.each(Object.values(skins))('call highlight: $id', (skin: SceneSkin) => {
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    time = 1
    grown.count = 0
    store().reset()
    useMembrane.getState().clear()
    useEdgeFilterStore.getState().chooseConnection(null)
    store().setActiveSkin(skin.id)
    store().setCameraPosition({ x: 0, y: 300, z: 0 })
    // The camera would set the level again on every frame
    store().setLodManualOverride(true)
    store().setLodLevel(2)
    root = createRoot(document.createElement('canvas'))
    await root.configure({
      gl: renderer,
      frameloop: 'never',
      size: { width: 100, height: 100, top: 0, left: 0 },
    })
    await act(async () => store().setParseResult(toCallParseResult()))
    const drawn = await drawIn(root, <CityView />)
    r3f = drawn.r3f
    scene = drawn.scene
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    store().clearWorkspaceData()
    store().reset()
    useMembrane.getState().clear()
    vi.unstubAllGlobals()
  })

  it('draws the calls of a selected method in cyan and the other edges faint', async () => {
    const looks = await drawWithSelection('Trio.open')
    expect(states(looks)).toEqual(['dimmed', 'highlighted'])
    const cyan = looks.filter(({ color }) => color === CYAN)
    expect(cyan.every(({ opacity }) => opacity === HIGHLIGHT_OPACITY)).toBe(true)
    expect(store().selectedNodeId).toBe('Trio.open')
    shownBySkin.set(skin.id, states(looks))
  })

  it('highlights the calls of all methods when the class is selected', async () => {
    expect(states(await drawWithSelection('Trio'))).toEqual(['highlighted'])
  })

  it('keeps the look as it was for a method without calls and for no selection', async () => {
    const none = await drawWithSelection('Trio.guarded')
    expect(none.length).toBeGreaterThan(0)
    expect(states(none)).toEqual(['default'])
    expect(await drawWithSelection(null)).toHaveLength(0)
  })

  it('does not grow the vines or change the layout when the selection changes inside one class', async () => {
    await drawWithSelection('Trio.open')
    const positions = store().layoutPositions
    const count = grown.count
    await drawWithSelection('Trio.hidden')
    await drawWithSelection('Trio')
    await drawWithSelection('Trio.guarded')
    expect(store().layoutPositions).toBe(positions)
    expect(grown.count).toBe(count)
  })

  it('draws a chosen connection in cyan and full, the others faint', async () => {
    expect(states(await drawWithSelection('Single.only'))).toEqual(['highlighted'])
    const { layoutPositions } = store()
    const count = grown.count

    act(() =>
      useEdgeFilterStore.getState().chooseConnection({
        edgeId: 'Single.only--calls--Remote.distant',
        source: 'Single.only',
        target: 'Remote.distant',
      })
    )
    const looks = await drawWithSelection('Single.only')

    expect(states(looks)).toEqual(['dimmed', 'highlighted'])
    const opacities = (cyan: boolean) =>
      new Set(looks.filter(({ color }) => (color === CYAN) === cyan).map(({ opacity }) => opacity))
    expect(opacities(true)).toEqual(new Set([HIGHLIGHT_OPACITY]))
    expect(opacities(false)).toEqual(new Set([DIMMED_OPACITY]))
    expect(store().layoutPositions).toBe(layoutPositions)
    expect(grown.count).toBe(count)

    // The view itself ends the choice when another node gets selected
    await drawWithSelection('Trio')
    expect(useEdgeFilterStore.getState().chosen).toBeNull()
  })

  it('works at LOD 4, where more edges are drawn', async () => {
    act(() => store().setLodLevel(4))
    expect(states(await drawWithSelection('Trio.open'))).toEqual(['dimmed', 'highlighted'])
  })
})

describe('both skins', () => {
  it('highlight the same drawn edges, as decided in highlightOf', () => {
    act(() => {
      store().setParseResult(toCallParseResult())
      store().selectNode('Trio.open')
    })
    const { result } = renderHook(() => useOverheadEdges(symbolGraph))
    const ids = drawnCalls
      .filter((edge) => result.current.highlightOf(edge) === 'highlighted')
      .map(({ id }) => id)
    expect(ids).toEqual(['Trio--calls-->Single'])
    expect(shownBySkin.size).toBe(Object.keys(skins).length)
    expect(new Set([...shownBySkin.values()].map((shown) => shown.join())).size).toBe(1)
    store().reset()
  })
})
