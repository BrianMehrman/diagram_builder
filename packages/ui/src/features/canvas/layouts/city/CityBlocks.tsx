/**
 * CityBlocks Sub-Orchestrator
 *
 * Renders ground-level city elements: district grounds, highway signs, the files with
 * their buildings (CityDistricts), and external buildings (infrastructure landmarks +
 * wireframe fallback).
 *
 * Extracted from CityView as part of Epic 10, Story 10-3.
 */

import { useMemo } from 'react'
import { ExternalBuilding } from '../../views/ExternalBuilding'
import { DistrictGround } from '../../components/DistrictGround'
import { createInfrastructureElement } from '../../views/InfrastructureFactory'
import { getDistrictColor } from '../../components/districtGroundUtils'
import { getSignVisibility, renderSign } from '../../components/signs'
import { buildIncomingEdgeCounts, detectBaseClasses } from '../../views/inheritanceUtils'
import { useCanvasStore } from '../../store'
import { CityDistricts } from './CityDistricts'
import { useCityLayout } from './useCityLayout'
import { useCityFiltering } from './useCityFiltering'
import { ENTRY_DISTRICT_ID } from '../../layout/engines/radialCityLayout'
import { useDistrictMap } from '../../hooks/useDistrictMap'
import type { IVMGraph } from '../../../../shared/types'

interface CityBlocksProps {
  graph: IVMGraph
}

/** Ground extends this far past the outermost corner of the top-level plots */
const ENTRY_GROUND_MARGIN = 1

export function CityBlocks({ graph }: CityBlocksProps) {
  const lodLevel = useCanvasStore((s) => s.lodLevel)

  const { positions, districtArcs, districts } = useCityLayout()
  const { externalNodes, childrenByFile, methodsByClass, nodeMap } = useCityFiltering(
    graph,
    positions
  )
  const { nestedTypeMap } = useDistrictMap(graph.nodes)

  const incomingEdgeCounts = useMemo(() => buildIncomingEdgeCounts(graph.edges), [graph.edges])
  const baseClassIds = useMemo(() => detectBaseClasses(graph.edges), [graph.edges])

  return (
    <>
      {/* District ground planes (radial layout) */}
      {districtArcs.map((arc, index) => (
        <DistrictGround
          key={`${arc.id}-${arc.ringDepth}`}
          arcStart={arc.arcStart}
          arcEnd={arc.arcEnd}
          innerRadius={arc.innerRadius}
          outerRadius={arc.outerRadius}
          color={getDistrictColor(arc.id, index)}
          label={arc.id}
        />
      ))}

      {/* Ground under the plots of the top-most folder, like the districts have */}
      {districts.map((district, index) =>
        district.id === ENTRY_DISTRICT_ID ? (
          <DistrictGround
            key={`ground-${district.id}`}
            arcStart={district.arc.arcStart}
            arcEnd={district.arc.arcEnd}
            innerRadius={district.arc.innerRadius}
            outerRadius={district.arc.outerRadius + ENTRY_GROUND_MARGIN}
            color={getDistrictColor(district.id, index)}
            label="top-level files"
          />
        ) : null
      )}

      {/* District highway signs (LOD-controlled) */}
      {districtArcs.map((arc) => {
        const midAngle = (arc.arcStart + arc.arcEnd) / 2
        const signRadius = arc.outerRadius + 1
        const districtLabel = (arc.id ?? '').split('/').pop() || arc.id || 'district'
        return renderSign({
          key: `district-sign-${arc.id}-${arc.ringDepth}`,
          signType: 'highway',
          text: districtLabel,
          position: {
            x: Math.cos(midAngle) * signRadius,
            y: 1.5,
            z: Math.sin(midAngle) * signRadius,
          },
          visible: getSignVisibility('highway', lodLevel),
        })
      })}

      {/* Files as land plots with buildings on them */}
      <CityDistricts
        districts={districts}
        graph={graph}
        nodeMap={nodeMap}
        childrenByFile={childrenByFile}
        methodsByClass={methodsByClass}
        nestedTypeMap={nestedTypeMap}
        incomingEdgeCounts={incomingEdgeCounts}
        baseClassIds={baseClassIds}
      />

      {/* External library buildings — infrastructure landmarks or wireframe fallback */}
      {externalNodes.map((node) => {
        const pos = positions.get(node.id)
        if (!pos) return null

        const landmark = createInfrastructureElement(node, pos)
        if (landmark) return landmark

        return <ExternalBuilding key={node.id} node={node} position={pos} />
      })}
    </>
  )
}
