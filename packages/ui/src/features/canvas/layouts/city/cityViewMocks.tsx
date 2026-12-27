/**
 * Stand-ins for the leaf components the city draws, used by the CityView suites.
 *
 * Each suite names the leaf's own module path in vi.mock, so the suites keep working when
 * CityView reaches the same modules through a skin registry.
 */

import type { ReactNode } from 'react'
import type { IVMNode, Position3D } from '../../../../shared/types'
import type { FilePlot } from '../../components/FilePlots'
import type { LabelItem } from '../../components/NearbyLabels'
import { cityLayoutMock } from './cityViewTestUtils'

export const fiberModule = {
  Canvas: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  useFrame: () => undefined,
  useThree: () => ({ camera: { position: { x: 0, y: 5, z: 10 } }, gl: {} }),
}

export const dreiModule = {
  Text: () => <div data-testid="drei-text" />,
  Billboard: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Html: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Grid: () => <div data-testid="drei-grid" />,
  Line: () => <div data-testid="drei-line" />,
}

export const layoutModule = { useCityLayout: () => cityLayoutMock }

export const groundPlaneModule = {
  GroundPlane: ({ opacity }: { opacity?: number }) => (
    <div data-testid="ground-plane" data-opacity={String(opacity)} />
  ),
}

export const lodControllerModule = { LodController: () => <div data-testid="lod-controller" /> }

export const districtGroundModule = {
  DistrictGround: ({ label }: { label: string }) => (
    <div data-testid={`district-ground-${label}`} />
  ),
}

export const filePlotsModule = {
  FilePlots: ({ plots }: { plots: FilePlot[] }) => (
    <div data-testid="file-plots">
      {plots.map((p) => (
        <div key={p.block.fileId} data-testid={`file-plot-${p.block.fileId}`} />
      ))}
    </div>
  ),
}

export const nearbyLabelsModule = {
  NearbyLabels: ({ items }: { items: LabelItem[] }) => (
    <div data-testid="nearby-labels">
      {items.map((item) => (
        <div key={item.id} data-testid={`label-${item.id}`}>
          {item.render()}
        </div>
      ))}
    </div>
  ),
}

export const functionShopsModule = {
  FunctionShops: ({ shops }: { shops: Array<{ id: string }> }) => (
    <div data-testid="function-shops" data-ids={shops.map((s) => s.id).join(',')} />
  ),
}

export const smallBuildingsModule = {
  SmallBuildings: ({ kind, items }: { kind: string; items: Array<{ id: string }> }) => (
    <>
      {items.map(({ id }) => (
        <div key={id} data-testid={`small-${kind}-${id}`} />
      ))}
    </>
  ),
}

export const labelTextModule = {
  LabelText: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
}

export const buildingLabelModule = {
  BuildingLabel: ({ children }: { children?: ReactNode }) => (
    <div data-testid="building-label">{children}</div>
  ),
}

export const xrayBuildingModule = {
  XRayBuilding: ({ node }: { node: IVMNode }) => <div data-testid={`xray-building-${node.id}`} />,
}

export const buildingFactoryModule = {
  createBuildingElement: (node: IVMNode) => {
    const abstract = node.metadata.properties?.isAbstract === true
    const kind = abstract ? 'abstract' : node.type
    return <div key={node.id} data-testid={`building-${kind}-${node.id}`} />
  },
}

export const externalBuildingModule = {
  ExternalBuilding: ({ node }: { node: IVMNode }) => (
    <div data-testid={`external-building-${node.id}`} />
  ),
}

export const infrastructureFactoryModule = { createInfrastructureElement: () => null }

export const renderSignModule = {
  renderSign: (props: { key: string; visible: boolean }) => (
    <div key={props.key} data-testid={`sign-${props.key}`} data-visible={String(props.visible)} />
  ),
}

interface Ends {
  sourcePosition: Position3D
  targetPosition: Position3D
  edgeType: string
}

export const overheadWireModule = {
  OverheadWire: (p: Ends) => (
    <div
      data-testid={`overhead-wire-${p.edgeType}`}
      data-source-x={p.sourcePosition.x}
      data-target-x={p.targetPosition.x}
    />
  ),
}

export const groundShadowModule = { GroundShadow: () => null }

export const undergroundPipesModule = {
  UndergroundPipes: ({ pipes }: { pipes: Array<Ends & { id: string }> }) => (
    <>
      {pipes.map((p) => (
        <div
          key={p.id}
          data-testid={`underground-pipe-${p.edgeType}`}
          data-source-x={p.sourcePosition.x}
          data-target-x={p.targetPosition.x}
        />
      ))}
    </>
  ),
}

export const smogOverlayModule = { SmogOverlay: () => <div data-testid="smog-overlay" /> }
export const craneModule = { ConstructionCrane: () => null }
export const coverageGlowModule = { CoverageGlow: () => null }
export const deprecatedOverlayModule = { DeprecatedOverlay: () => null }
