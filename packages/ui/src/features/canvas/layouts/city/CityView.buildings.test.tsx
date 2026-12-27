/**
 * CityView building tests: plots, class/function/interface buildings, external buildings,
 * x-ray, and the signs and labels that depend on the level of detail.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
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
  '../../components/buildings/SmallBuildings',
  async () => (await import('./cityViewMocks')).smallBuildingsModule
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
  '../../components/UndergroundPipes',
  async () => (await import('./cityViewMocks')).undergroundPipesModule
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

describe('CityView buildings', () => {
  describe('file plots and buildings', () => {
    it('draws one land plot per file block', () => {
      const { getAllByTestId } = render(<CityView />)
      const plots = getAllByTestId(/^file-plot-/).map((p) => p.dataset.testid)
      expect(plots).toEqual(['file-plot-file-a', 'file-plot-file-d'])
    })

    it('draws class, interface and abstract class buildings on the plots', () => {
      const { getByTestId } = render(<CityView />)
      expect(getByTestId('building-class-class-b')).not.toBeNull()
      expect(getByTestId('building-class-class-g')).not.toBeNull()
      expect(getByTestId('small-interface-iface-e')).not.toBeNull()
      expect(getByTestId('small-variable-var-i')).not.toBeNull()
      expect(getByTestId('building-abstract-abs-f')).not.toBeNull()
    })

    it('shows the name of a variable once: on its sign if visible, else on a label', () => {
      const labelsAt = (lod: number) => {
        store().setLodLevel(lod)
        const { getByTestId, unmount } = render(<CityView />)
        const item = getByTestId('label-building-var-i')
        const labels = item.querySelectorAll('[data-testid="building-label"]').length
        unmount()
        return labels
      }
      expect(labelsAt(2)).toBe(1)
      expect(labelsAt(4)).toBe(0)
    })

    it('draws functions as shops, in one batch', () => {
      const { getByTestId, queryByTestId } = render(<CityView />)
      expect(getByTestId('function-shops').dataset.ids).toBe('func-c,func-h')
      expect(queryByTestId('building-function-func-c')).toBeNull()
    })

    it('does not draw a building for a file node: the file is the plot', () => {
      const { queryByTestId } = render(<CityView />)
      expect(queryByTestId('building-file-file-a')).toBeNull()
    })
  })

  describe('external buildings', () => {
    it('draws a wireframe building for an external library', () => {
      const { getByTestId } = render(<CityView />)
      expect(getByTestId('external-building-ext-lib')).not.toBeNull()
    })

    it('does not draw an external library as a plot or an internal building', () => {
      const { queryByTestId } = render(<CityView />)
      expect(queryByTestId('file-plot-ext-lib')).toBeNull()
      expect(queryByTestId('building-file-ext-lib')).toBeNull()
    })
  })

  describe('x-ray', () => {
    it('draws the same buildings as without x-ray, at their real size: the interiors show through', () => {
      const { queryAllByTestId } = render(<CityView />)
      const normal = queryAllByTestId(/^building-/).map((el) => el.dataset.testid)
      act(() => store().toggleXRay())
      const xray = queryAllByTestId(/^building-/).map((el) => el.dataset.testid)
      expect(xray.length).toBeGreaterThan(0)
      expect(xray).toEqual(normal)
      expect(queryAllByTestId(/^xray-building-/)).toHaveLength(0)
    })

    it('outlines every structure of the city, far or near, and nothing when x-ray is off', () => {
      const { container, queryAllByTestId } = render(<CityView />)
      const outlines = () => container.querySelectorAll('[name="xray-outlines"]')
      const structures = store().envelopes.byId.size
      expect(structures).toBeGreaterThan(0)
      expect(outlines()).toHaveLength(0)
      // The camera is far from all of them; the outline is for all, not the near ones
      act(() => store().setCameraPosition({ x: 0, y: 5000, z: 0 }))
      act(() => store().toggleXRay())
      expect(outlines()).toHaveLength(1)
      expect(queryAllByTestId(/^building-/).length).toBeGreaterThan(0)
      act(() => store().toggleXRay())
      expect(outlines()).toHaveLength(0)
    })

    it('keeps the plots in x-ray mode', () => {
      store().toggleXRay()
      const { getByTestId } = render(<CityView />)
      expect(getByTestId('file-plot-file-a')).not.toBeNull()
    })
  })

  describe('signs and labels by level of detail', () => {
    it('draws no labels or signs at LOD 1', () => {
      store().setLodLevel(1)
      const { queryByTestId } = render(<CityView />)
      expect(queryByTestId('nearby-labels')).toBeNull()
    })

    it('labels each file plot with its file name from LOD 2', () => {
      store().setLodLevel(2)
      const { getByTestId } = render(<CityView />)
      expect(getByTestId('label-plot-file-a').textContent).toContain('file-a')
      expect(getByTestId('label-plot-file-d').textContent).toContain('file-d')
    })

    it('hangs a sign on a class from LOD 2', () => {
      store().setLodLevel(2)
      const { getByTestId } = render(<CityView />)
      expect(getByTestId('sign-sign-class-b').dataset.visible).toBe('true')
    })

    it('names a function shop with a label from LOD 2', () => {
      store().setLodLevel(2)
      const { getByTestId } = render(<CityView />)
      expect(getByTestId('label-building-func-c').textContent).toContain('func-c')
    })

    it('draws only the plot labels in x-ray mode', () => {
      store().setLodLevel(2)
      store().toggleXRay()
      const { queryByTestId } = render(<CityView />)
      expect(queryByTestId('label-plot-file-a')).not.toBeNull()
      expect(queryByTestId('label-building-class-b')).toBeNull()
    })
  })
})
