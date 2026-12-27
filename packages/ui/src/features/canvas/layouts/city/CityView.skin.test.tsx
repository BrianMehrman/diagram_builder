/**
 * CityView draws the world through the active skin's five slots and nothing else.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import type { IVMGraph } from '../../../../shared/types'
import { CityView } from './CityView'
import { skins } from '../../skins'
import type { SceneSkin } from '../../skins'
import { useCanvasStore } from '../../store'
import { GRAPH, resetCityStore } from './cityViewTestUtils'

vi.mock('@react-three/fiber', async () => (await import('./cityViewMocks')).fiberModule)
vi.mock('@react-three/drei', async () => (await import('./cityViewMocks')).dreiModule)
vi.mock('./useCityLayout', async () => (await import('./cityViewMocks')).layoutModule)
vi.mock(
  '../../components/LodController',
  async () => (await import('./cityViewMocks')).lodControllerModule
)

const store = () => useCanvasStore.getState()
const LAYERS = ['Structures', 'Overhead', 'Atmosphere', 'Underground'] as const
const graphs: Partial<Record<(typeof LAYERS)[number], IVMGraph>> = {}

const layer = (name: (typeof LAYERS)[number]) =>
  function Layer({ graph }: { graph: IVMGraph }) {
    graphs[name] = graph
    return <div data-testid={`slot-${name}`} />
  }

/** A skin that shares nothing with the architect skin */
const testSkin: SceneSkin = {
  id: 'gardener',
  label: 'Test',
  Structures: layer('Structures'),
  Overhead: layer('Overhead'),
  Atmosphere: layer('Atmosphere'),
  Underground: layer('Underground'),
  Ground: (props) => <div data-testid="slot-Ground" data-props={JSON.stringify(props)} />,
}

describe('CityView skin slots', () => {
  const registered = skins.gardener

  beforeEach(() => {
    resetCityStore()
    skins.gardener = testSkin
    store().setActiveSkin('gardener')
  })

  afterEach(() => {
    skins.gardener = registered
  })

  it('draws the four layers with the graph of the layout', () => {
    const { getByTestId } = render(<CityView />)
    for (const name of LAYERS) {
      expect(getByTestId(`slot-${name}`)).not.toBeNull()
      expect(graphs[name]).toBe(GRAPH)
    }
  })

  it('gives the ground its size, and the opacity of the underground toggle', () => {
    const { getByTestId } = render(<CityView />)
    const props = () => JSON.parse(getByTestId('slot-Ground').dataset.props!) as unknown
    expect(props()).toEqual({ width: 100, depth: 100, opacity: 1 })

    act(() => store().toggleUndergroundVisible())
    expect(props()).toEqual({ width: 100, depth: 100, opacity: 0.35 })
  })

  it('draws nothing of the architect skin', () => {
    const { container } = render(<CityView />)
    const ids = [...container.querySelectorAll<HTMLElement>('[data-testid]')].map(
      (element) => element.dataset.testid
    )
    expect(ids.sort()).toEqual(
      ['lod-controller', 'slot-Ground', ...LAYERS.map((name) => `slot-${name}`)].sort()
    )
  })

  it('hides structures, overhead and atmosphere with the above-ground layer', () => {
    store().toggleLayer('aboveGround')
    const { queryByTestId } = render(<CityView />)
    expect(queryByTestId('slot-Structures')).toBeNull()
    expect(queryByTestId('slot-Overhead')).toBeNull()
    expect(queryByTestId('slot-Atmosphere')).toBeNull()
    expect(queryByTestId('slot-Underground')).not.toBeNull()
    expect(queryByTestId('slot-Ground')).not.toBeNull()
  })

  it('changes the skin while the city is open', () => {
    const architect = skins.architect
    skins.architect = { ...testSkin, Structures: () => <div data-testid="other-structures" /> }
    try {
      const { queryByTestId } = render(<CityView />)
      expect(queryByTestId('slot-Structures')).not.toBeNull()

      act(() => store().setActiveSkin('architect'))
      expect(queryByTestId('slot-Structures')).toBeNull()
      expect(queryByTestId('other-structures')).not.toBeNull()
    } finally {
      skins.architect = architect
    }
  })
})
