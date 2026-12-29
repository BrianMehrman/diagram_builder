/**
 * A file with more children than the largest plot has room for (14-15): every skin says how many
 * are not drawn, and no indicator marks a thing that is not there.
 */

import { act, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot, extend, type ReconcilerRoot } from '@react-three/fiber'
import * as THREE from 'three'
import { renderHook } from '@testing-library/react'
import { useCanvasStore } from '../store'
import { CityView } from '../layouts/city/CityView'
import { useIndicators } from '../layouts/city/useIndicators'
import { MAX_DRAWN_CHILDREN } from '../layout/engines/blockLayoutUtils'
import { createRepoGraph } from '../layout/testing/repoGraph'
import { toParseResult } from './conformanceFixtures'
import { drawIn, renderer } from './conformanceHarness'
import { skins } from './index'

extend(THREE as unknown as Parameters<typeof extend>[0])

vi.mock('@react-three/drei', async (importActual) => ({
  ...(await importActual<typeof import('@react-three/drei')>()),
  Text: ({ children }: { children?: ReactNode }) => <group name={`text ${String(children)}`} />,
  Html: () => <group name="html" />,
}))

const store = () => useCanvasStore.getState()
const base = createRepoGraph({ files: { 'src/huge.ts': MAX_DRAWN_CHILDREN + 1300, 'src/a.ts': 2 } })
const graph = {
  ...base,
  nodes: base.nodes.map((node) => ({
    ...node,
    metadata: { ...node.metadata, properties: { isDeprecated: true } },
  })),
}

describe.each(Object.values(skins))('a huge file: $id', (skin) => {
  let root: ReconcilerRoot<HTMLCanvasElement>
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    store().reset()
    store().setActiveSkin(skin.id)
    act(() => store().setParseResult(toParseResult(graph)))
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
    vi.unstubAllGlobals()
  })

  it('says once how many are not drawn, and nothing for a normal file', async () => {
    const { scene } = await drawIn(root, <CityView />)
    const markers: string[] = []
    scene.traverse(({ name }) => {
      if (name.startsWith('text +')) markers.push(name)
    })
    expect(markers).toEqual(['text +1,300 more in this file'])
  })

  it('marks only what is drawn', () => {
    store().setLodLevel(3)
    act(() => {
      if (!store().citySettings.atmosphereOverlays.deprecated) {
        store().toggleAtmosphereOverlay('deprecated')
      }
    })
    const { result } = renderHook(() => useIndicators(graph))
    expect(result.current.deprecated).toHaveLength(MAX_DRAWN_CHILDREN + 2)
  })
})
