/**
 * CityAtmosphere Sub-Orchestrator
 *
 * Draws the indicators on top of the city; `useIndicators` decides where:
 * - ConstructionCrane: high-churn buildings (top 10% changeCount)
 * - CoverageGlow: test coverage as one instanced glow (no scene lights, so cost is flat)
 * - SmogOverlay: complexity haze over high-complexity districts
 * - DeprecatedOverlay: dark striped overlay on deprecated buildings
 *
 * An indicator that is off, or has no data, is not mounted: it costs nothing.
 */

import { ConstructionCrane } from '../../components/atmosphere/ConstructionCrane'
import { CoverageGlow } from '../../components/atmosphere/CoverageGlow'
import { SmogOverlay } from '../../components/atmosphere/SmogOverlay'
import { DeprecatedOverlay } from '../../components/atmosphere/DeprecatedOverlay'
import { useIndicators } from './useIndicators'
import type { IVMGraph } from '../../../../shared/types'

interface CityAtmosphereProps {
  graph: IVMGraph
}

export function CityAtmosphere({ graph }: CityAtmosphereProps) {
  const { churned, deprecated, covered, complex } = useIndicators(graph)

  return (
    <group name="city-atmosphere">
      {/* Construction crane — high churn buildings; stands on the roof */}
      {churned.map(({ node, position, building }) => (
        <ConstructionCrane
          key={`crane-${node.id}`}
          node={node}
          position={position}
          buildingHeight={building.height}
          roofY={building.roofY}
        />
      ))}

      {/* Deprecated overlay — dark striped box around the drawn building */}
      {deprecated.map(({ node, building }) => (
        <DeprecatedOverlay key={`deprecated-${node.id}`} building={building} />
      ))}

      {/* Coverage glow: one instanced mesh for the whole city */}
      {covered.length > 0 && <CoverageGlow items={covered} />}

      {/* Per-district indicator: smog overlay */}
      {complex.length > 0 && <SmogOverlay districts={complex} />}
    </group>
  )
}
