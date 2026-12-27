/**
 * CityAtmosphere Sub-Orchestrator
 *
 * Orchestrates all atmospheric indicators on top of the city:
 * - ConstructionCrane: high-churn buildings (top 10% changeCount)
 * - CoverageGlow: test coverage as one instanced glow (no scene lights, so cost is flat)
 * - SmogOverlay: complexity haze over high-complexity districts
 * - DeprecatedOverlay: dark striped overlay on deprecated buildings
 *
 * All indicators are:
 * - Gated by LOD 3+ (each component handles its own check)
 * - Toggleable via `atmosphereOverlays` store settings
 * - Data-graceful: missing data → indicator simply doesn't render
 * - Not mounted when toggle is off (AC-5: zero render cost)
 */

import { useMemo } from 'react'
import { ConstructionCrane } from '../../components/atmosphere/ConstructionCrane'
import { CoverageGlow } from '../../components/atmosphere/CoverageGlow'
import type { CoverageGlowItem } from '../../components/atmosphere/coverageGlowUtils'
import { SmogOverlay } from '../../components/atmosphere/SmogOverlay'
import { DeprecatedOverlay } from '../../components/atmosphere/DeprecatedOverlay'
import { shouldShowCrane, computeCraneThreshold } from '../../components/atmosphere/craneUtils'
import { groupNodesByDistrict } from '../../components/atmosphere/smogUtils'
import { getTestCoverage } from '../../components/atmosphere/coverageLightingUtils'
import { isDeprecated } from '../../components/atmosphere/deprecatedUtils'
import { getDrawnBuilding } from '../../components/buildings/drawnBuilding'
import { buildIncomingEdgeCounts, detectBaseClasses } from '../../views/inheritanceUtils'
import { useCanvasStore } from '../../store'
import { useCityLayout } from './useCityLayout'
import { useCityFiltering } from './useCityFiltering'
import type { IVMGraph } from '../../../../shared/types'

interface CityAtmosphereProps {
  graph: IVMGraph
}

/** Node types that represent buildings (cranes, lighting, deprecated apply to these) */
const BUILDING_TYPES = new Set(['class', 'function', 'interface', 'abstract_class'])

export function CityAtmosphere({ graph }: CityAtmosphereProps) {
  const overlays = useCanvasStore((s) => s.citySettings.atmosphereOverlays)
  const lodLevel = useCanvasStore((s) => s.lodLevel)

  const heightEncoding = useCanvasStore((s) => s.citySettings.heightEncoding)

  const { positions, districts } = useCityLayout()
  const { internalNodes, nodeMap } = useCityFiltering(graph, positions, districts)

  // Same inputs the buildings are drawn from (CityBlocks / CityDistricts)
  const incomingEdgeCounts = useMemo(() => buildIncomingEdgeCounts(graph.edges), [graph.edges])
  const baseClassIds = useMemo(() => detectBaseClasses(graph.edges), [graph.edges])

  // All hooks must be called unconditionally (React rules of hooks)
  const buildingNodes = useMemo(() => {
    return internalNodes.filter((n) => BUILDING_TYPES.has(n.type) && positions.has(n.id))
  }, [internalNodes, positions])

  const craneThreshold = useMemo(
    () => (overlays.cranes ? computeCraneThreshold(buildingNodes) : Infinity),
    [buildingNodes, overlays.cranes]
  )

  // A district's nodes are the ones the layout placed in it; the entry district is included
  const districtNodeMap = useMemo(
    () => groupNodesByDistrict(districts, nodeMap),
    [districts, nodeMap]
  )
  const districtArcs = useMemo(() => districts.map((d) => d.arc), [districts])

  // One entry per building, drawn from the same inputs as the building itself
  const glowItems = useMemo<CoverageGlowItem[]>(() => {
    if (!overlays.lighting) return []
    const items: CoverageGlowItem[] = []
    for (const node of buildingNodes) {
      const pos = positions.get(node.id)
      const coverage = getTestCoverage(node)
      if (!pos || coverage == null) continue
      items.push({
        coverage,
        building: getDrawnBuilding(node, pos, {
          encodingOptions: {
            encoding: heightEncoding,
            incomingEdgeCount: incomingEdgeCounts.get(node.id) ?? 0,
          },
          isBaseClass: baseClassIds.has(node.id),
        }),
      })
    }
    return items
  }, [
    overlays.lighting,
    buildingNodes,
    positions,
    heightEncoding,
    incomingEdgeCounts,
    baseClassIds,
  ])

  // AC-5: If all toggles are off OR LOD < 3, render nothing (zero cost)
  const anyEnabled = overlays.cranes || overlays.lighting || overlays.smog || overlays.deprecated
  if (!anyEnabled || lodLevel < 3) return null

  return (
    <group name="city-atmosphere">
      {/* Per-building indicators */}
      {buildingNodes.map((node) => {
        const pos = positions.get(node.id)
        if (!pos) return null
        const drawn = getDrawnBuilding(node, pos, {
          encodingOptions: {
            encoding: heightEncoding,
            incomingEdgeCount: incomingEdgeCounts.get(node.id) ?? 0,
          },
          isBaseClass: baseClassIds.has(node.id),
        })

        return (
          <group key={`atmo-${node.id}`}>
            {/* Construction crane — high churn buildings; stands on the roof */}
            {overlays.cranes && shouldShowCrane(node, craneThreshold) && (
              <ConstructionCrane
                node={node}
                position={pos}
                buildingHeight={drawn.height}
                roofY={drawn.roofY}
              />
            )}

            {/* Deprecated overlay — dark striped box around the drawn building */}
            {overlays.deprecated && isDeprecated(node) && <DeprecatedOverlay building={drawn} />}
          </group>
        )
      })}

      {/* Coverage glow: one instanced mesh for the whole city */}
      {overlays.lighting && <CoverageGlow items={glowItems} />}

      {/* Per-district indicator: smog overlay */}
      {overlays.smog && <SmogOverlay districts={districtArcs} districtNodeMap={districtNodeMap} />}
    </group>
  )
}
