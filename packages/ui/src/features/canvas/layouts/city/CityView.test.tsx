/**
 * CityView shell tests: ground, district grounds, ground fade, camera, above-ground gate.
 * Buildings are in CityView.buildings.test.tsx, wires and pipes in CityView.edges.test.tsx.
 * All run against the default city (v2).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Profiler } from 'react'
import { act, render } from '@testing-library/react'
import { CityView } from './CityView'
import { useCanvasStore } from '../../store'
import { resetCityStore } from './cityViewTestUtils'

// Leaf components are mocked by their own module paths
vi.mock('@react-three/fiber', async () => (await import('./cityViewMocks')).fiberModule)
vi.mock('@react-three/drei', async () => (await import('./cityViewMocks')).dreiModule)
vi.mock('./useCityLayout', async () => (await import('./cityViewMocks')).layoutModule)
vi.mock('../../views/GroundPlane', async () => (await import('./cityViewMocks')).groundPlaneModule)
vi.mock(
  '../../components/LodController',
  async () => (await import('./cityViewMocks')).lodControllerModule
)
vi.mock(
  '../../components/DistrictGround',
  async () => (await import('./cityViewMocks')).districtGroundModule
)
vi.mock('../../components/FilePlots', async () => (await import('./cityViewMocks')).filePlotsModule)
vi.mock(
  '../../components/NearbyLabels',
  async () => (await import('./cityViewMocks')).nearbyLabelsModule
)
vi.mock(
  '../../components/buildings/FunctionShops',
  async () => (await import('./cityViewMocks')).functionShopsModule
)
vi.mock(
  '../../components/labels/LabelText',
  async () => (await import('./cityViewMocks')).labelTextModule
)
vi.mock(
  '../../components/buildings/BuildingLabel',
  async () => (await import('./cityViewMocks')).buildingLabelModule
)
vi.mock(
  '../../views/XRayBuilding',
  async () => (await import('./cityViewMocks')).xrayBuildingModule
)
vi.mock(
  '../../views/BuildingFactory',
  async () => (await import('./cityViewMocks')).buildingFactoryModule
)
vi.mock(
  '../../views/ExternalBuilding',
  async () => (await import('./cityViewMocks')).externalBuildingModule
)
vi.mock(
  '../../views/InfrastructureFactory',
  async () => (await import('./cityViewMocks')).infrastructureFactoryModule
)
vi.mock(
  '../../components/signs/renderSign',
  async () => (await import('./cityViewMocks')).renderSignModule
)
vi.mock(
  '../../components/OverheadWire',
  async () => (await import('./cityViewMocks')).overheadWireModule
)
vi.mock(
  '../../components/GroundShadow',
  async () => (await import('./cityViewMocks')).groundShadowModule
)
vi.mock(
  '../../components/UndergroundPipe',
  async () => (await import('./cityViewMocks')).undergroundPipeModule
)
vi.mock(
  '../../components/atmosphere/SmogOverlay',
  async () => (await import('./cityViewMocks')).smogOverlayModule
)
vi.mock(
  '../../components/atmosphere/ConstructionCrane',
  async () => (await import('./cityViewMocks')).craneModule
)
vi.mock(
  '../../components/atmosphere/CoverageGlow',
  async () => (await import('./cityViewMocks')).coverageGlowModule
)
vi.mock(
  '../../components/atmosphere/DeprecatedOverlay',
  async () => (await import('./cityViewMocks')).deprecatedOverlayModule
)

const store = () => useCanvasStore.getState()

beforeEach(() => {
  resetCityStore()
})

describe('CityView shell', () => {
  it('draws the ground plane and the LOD controller', () => {
    const { getByTestId } = render(<CityView />)
    expect(getByTestId('ground-plane')).not.toBeNull()
    expect(getByTestId('lod-controller')).not.toBeNull()
  })

  describe('ground opacity', () => {
    it('is solid while the underground layer is off', () => {
      const { getByTestId } = render(<CityView />)
      expect(getByTestId('ground-plane').dataset.opacity).toBe('1')
    })

    it('fades when the underground layer is turned on, and returns when it is off', () => {
      const { getByTestId } = render(<CityView />)

      act(() => store().toggleUndergroundVisible())
      expect(getByTestId('ground-plane').dataset.opacity).toBe('0.35')

      act(() => store().toggleUndergroundVisible())
      expect(getByTestId('ground-plane').dataset.opacity).toBe('1')
    })

    it('ignores the old underground mode flag', () => {
      const { getByTestId } = render(<CityView />)
      act(() => store().toggleUnderground())
      expect(getByTestId('ground-plane').dataset.opacity).toBe('1')
    })
  })

  describe('district grounds and signs', () => {
    it('draws one ground per district arc, labelled with the district', () => {
      const { getAllByTestId, getByTestId } = render(<CityView />)
      expect(getAllByTestId(/^district-ground-/)).toHaveLength(2)
      expect(getByTestId('district-ground-src/features')).not.toBeNull()
      expect(getByTestId('district-ground-src/utils')).not.toBeNull()
    })

    it('shows the district highway signs from the widest zoom', () => {
      store().setLodLevel(1)
      const { getAllByTestId } = render(<CityView />)
      const signs = getAllByTestId(/^sign-district-sign-/)
      expect(signs).toHaveLength(2)
      expect(signs.every((s) => s.dataset.visible === 'true')).toBe(true)
    })
  })

  describe('camera movement', () => {
    it('does not draw the city again when only the camera moves', () => {
      const onRender = vi.fn()
      render(
        <Profiler id="city" onRender={onRender}>
          <CityView />
        </Profiler>
      )
      onRender.mockClear()

      act(() => store().setCameraPosition({ x: 40, y: 50, z: 60 }))

      expect(onRender).not.toHaveBeenCalled()
    })
  })

  describe('above-ground gate', () => {
    function turnOnEverything() {
      store().setLodLevel(4)
      store().setCameraPosition({ x: 0, y: 5, z: 0 })
      store().toggleAtmosphereOverlay('smog')
    }

    it('draws plots, buildings, wires and atmosphere while the layer is on', () => {
      turnOnEverything()
      const { getByTestId, container } = render(<CityView />)
      expect(getByTestId('file-plot-file-a')).not.toBeNull()
      expect(getByTestId('building-class-class-b')).not.toBeNull()
      expect(getByTestId('overhead-wire-calls')).not.toBeNull()
      expect(container.querySelector('[name="city-atmosphere"]')).not.toBeNull()
    })

    it('draws none of them when the layer is off', () => {
      turnOnEverything()
      store().toggleLayer('aboveGround')
      const { queryByTestId, queryAllByTestId, container } = render(<CityView />)
      expect(queryByTestId('file-plots')).toBeNull()
      expect(queryAllByTestId(/^building-/)).toHaveLength(0)
      expect(queryByTestId('function-shops')).toBeNull()
      expect(queryAllByTestId(/^overhead-wire-/)).toHaveLength(0)
      expect(container.querySelector('[name="city-atmosphere"]')).toBeNull()
      expect(queryByTestId('smog-overlay')).toBeNull()
    })

    it('keeps the ground and the underground pipes when the layer is off', () => {
      store().toggleLayer('aboveGround')
      store().toggleUndergroundVisible()
      const { getByTestId, getAllByTestId } = render(<CityView />)
      expect(getByTestId('ground-plane')).not.toBeNull()
      expect(getAllByTestId(/^underground-pipe-/).length).toBeGreaterThan(0)
    })
  })
})
