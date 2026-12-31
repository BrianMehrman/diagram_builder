/**
 * CityView edge tests: overhead wires (calls) and underground pipes (imports, inheritance).
 * Edges inside one district are not drawn, so the fixture has two.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render } from '@testing-library/react'
import { CityView } from './CityView'
import { useCanvasStore } from '../../store'
import { useEdgeFilterStore } from '../../edgeFilterStore'
import { resetCityStore, xOf } from './cityViewTestUtils'
import type { EdgeKind } from '../../edgeFilter'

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

const toggleKind = (kind: EdgeKind) => useEdgeFilterStore.getState().toggleKind(kind)

beforeEach(() => {
  resetCityStore()
  useEdgeFilterStore.getState().resetFilter()
})

const FAR = { x: 1000, y: 5, z: 0 }
const NEAR = { x: 0, y: 5, z: 0 }

describe('CityView overhead wires', () => {
  it('draws a wire for a call between districts when the camera is close, at LOD 4', () => {
    store().setLodLevel(4)
    store().setCameraPosition(NEAR)
    const { getAllByTestId } = render(<CityView />)
    const wires = getAllByTestId('overhead-wire-calls')
    expect(wires).toHaveLength(1)
    expect(Number(wires[0]!.dataset.sourceX)).toBe(xOf('func-c'))
    expect(Number(wires[0]!.dataset.targetX)).toBe(xOf('func-h'))
  })

  it('does not draw a wire for a call inside one district', () => {
    store().setLodLevel(4)
    store().setCameraPosition(NEAR)
    const { getAllByTestId } = render(<CityView />)
    // Two calls edges in the fixture; only func-c to func-h crosses districts
    expect(getAllByTestId(/^overhead-wire-/)).toHaveLength(1)
  })

  it('draws no wires at LOD 4 when the camera is far from both ends', () => {
    store().setLodLevel(4)
    store().setCameraPosition(FAR)
    const { queryAllByTestId } = render(<CityView />)
    expect(queryAllByTestId(/^overhead-wire-/)).toHaveLength(0)
  })

  it.each([1, 2, 3])('draws no wires at LOD %i without a selection', (lod) => {
    store().setLodLevel(lod)
    store().setCameraPosition(NEAR)
    const { queryAllByTestId } = render(<CityView />)
    expect(queryAllByTestId(/^overhead-wire-/)).toHaveLength(0)
  })

  it('draws the wire of the selected node from LOD 2, whatever the camera distance', () => {
    store().setLodLevel(2)
    store().setCameraPosition(FAR)
    store().selectNode('func-c')
    const { getAllByTestId } = render(<CityView />)
    // One to another district, and one inside its own that shows only for a selected node
    const ends = getAllByTestId('overhead-wire-calls').map((wire) => [
      Number(wire.dataset.sourceX),
      Number(wire.dataset.targetX),
    ])
    expect(ends).toEqual([
      [xOf('func-c'), xOf('func-h')],
      [xOf('class-b'), xOf('func-c')],
    ])
  })

  it('draws no wire at LOD 1, even for a selected node', () => {
    store().setLodLevel(1)
    store().selectNode('func-c')
    const { queryAllByTestId } = render(<CityView />)
    expect(queryAllByTestId(/^overhead-wire-/)).toHaveLength(0)
  })

  it('hides the wire when calls are off, and brings it back', () => {
    store().setLodLevel(4)
    store().setCameraPosition(NEAR)
    toggleKind('calls')
    const { queryAllByTestId } = render(<CityView />)
    expect(queryAllByTestId(/^overhead-wire-/)).toHaveLength(0)

    act(() => toggleKind('calls'))
    expect(queryAllByTestId('overhead-wire-calls')).toHaveLength(1)
  })

  it('draws no call of a selected node when calls are off', () => {
    store().setLodLevel(2)
    store().selectNode('func-c')
    toggleKind('calls')
    const { queryAllByTestId } = render(<CityView />)
    expect(queryAllByTestId(/^overhead-wire-/)).toHaveLength(0)
  })

  it('draws no wire for imports or inheritance: those run underground', () => {
    store().setLodLevel(4)
    store().setCameraPosition(NEAR)
    const { queryAllByTestId } = render(<CityView />)
    expect(queryAllByTestId('overhead-wire-imports')).toHaveLength(0)
    expect(queryAllByTestId('overhead-wire-extends')).toHaveLength(0)
  })
})

describe('CityView underground pipes', () => {
  it('draws no pipes while the underground layer is off', () => {
    const { queryAllByTestId } = render(<CityView />)
    expect(queryAllByTestId(/^underground-pipe-/)).toHaveLength(0)
  })

  it('draws pipes for imports and inheritance between districts when the layer is on', () => {
    store().toggleUndergroundVisible()
    const { getAllByTestId } = render(<CityView />)
    const imports = getAllByTestId('underground-pipe-imports')
    const extendsPipes = getAllByTestId('underground-pipe-extends')
    expect(imports).toHaveLength(1)
    expect(Number(imports[0]!.dataset.sourceX)).toBe(xOf('file-a'))
    expect(Number(imports[0]!.dataset.targetX)).toBe(xOf('file-d'))
    expect(extendsPipes).toHaveLength(1)
    expect(Number(extendsPipes[0]!.dataset.sourceX)).toBe(xOf('class-g'))
  })

  it('draws no pipe for calls', () => {
    store().toggleUndergroundVisible()
    const { queryAllByTestId } = render(<CityView />)
    expect(queryAllByTestId('underground-pipe-calls')).toHaveLength(0)
  })

  it('removes the pipes when the layer is turned off again', () => {
    store().toggleUndergroundVisible()
    const { queryAllByTestId } = render(<CityView />)
    expect(queryAllByTestId(/^underground-pipe-/).length).toBeGreaterThan(0)

    act(() => store().toggleUndergroundVisible())
    expect(queryAllByTestId(/^underground-pipe-/)).toHaveLength(0)
  })

  it('hides pipes to external libraries until they are asked for', () => {
    store().toggleUndergroundVisible()
    const { queryAllByTestId } = render(<CityView />)
    const reaches = (id: string) =>
      queryAllByTestId('underground-pipe-imports').some(
        (p) => Number(p.dataset.targetX) === xOf(id)
      )
    expect(reaches('ext-lib')).toBe(false)

    act(() => store().toggleExternalPipes())
    expect(reaches('ext-lib')).toBe(true)
  })

  it('hides inheritance pipes when inheritance is off', () => {
    store().toggleUndergroundVisible()
    toggleKind('inheritance')
    const { queryAllByTestId } = render(<CityView />)
    expect(queryAllByTestId('underground-pipe-extends')).toHaveLength(0)
    expect(queryAllByTestId('underground-pipe-imports')).toHaveLength(1)
  })

  it('hides import pipes when imports are off', () => {
    store().toggleUndergroundVisible()
    store().toggleExternalPipes()
    toggleKind('imports')
    const { queryAllByTestId } = render(<CityView />)
    expect(queryAllByTestId('underground-pipe-imports')).toHaveLength(0)
    expect(queryAllByTestId('underground-pipe-extends')).toHaveLength(1)
  })

  it.each([
    ['class-g', 'inheritance'],
    ['file-a', 'imports'],
  ] as const)('draws no pipe of the selected %s when %s is off', (id, kind) => {
    store().selectNode(id)
    toggleKind(kind)
    const { queryAllByTestId } = render(<CityView />)
    expect(queryAllByTestId(/^underground-pipe-/)).toHaveLength(0)
  })

  it('shows only the pipes of a selected node even with the layer off', () => {
    store().selectNode('class-g')
    const { getAllByTestId, queryAllByTestId } = render(<CityView />)
    const pipes = getAllByTestId(/^underground-pipe-/)
    expect(pipes).toHaveLength(1)
    expect(pipes[0]!.dataset.testid).toBe('underground-pipe-extends')
    expect(queryAllByTestId('underground-pipe-imports')).toHaveLength(0)
  })

  it('shows the pipes of a selected node to external libraries', () => {
    store().selectNode('file-a')
    const { getAllByTestId } = render(<CityView />)
    expect(getAllByTestId('underground-pipe-imports')).toHaveLength(2)
  })
})
