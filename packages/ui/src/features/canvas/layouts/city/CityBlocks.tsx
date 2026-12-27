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
import { createInfrastructureElement } from '../../views/InfrastructureFactory'
import { getDistrictColor } from '../../components/districtGroundUtils'
import { buildIncomingEdgeCounts, detectBaseClasses } from '../../views/inheritanceUtils'
import { CityDistricts } from './CityDistricts'
import { DistrictGrounds } from './DistrictGrounds'
import { useCityLayout } from './useCityLayout'
import { useCityFiltering } from './useCityFiltering'
import { useDistrictMap } from '../../hooks/useDistrictMap'
import type { IVMGraph } from '../../../../shared/types'

interface CityBlocksProps {
  graph: IVMGraph
}

export function CityBlocks({ graph }: CityBlocksProps) {
  const { positions, districtArcs, districts } = useCityLayout()
  const { externalNodes, childrenByFile, methodsByClass, nodeMap } = useCityFiltering(
    graph,
    positions,
    districts
  )
  const { nestedTypeMap } = useDistrictMap(graph.nodes)

  const incomingEdgeCounts = useMemo(() => buildIncomingEdgeCounts(graph.edges), [graph.edges])
  const baseClassIds = useMemo(() => detectBaseClasses(graph.edges), [graph.edges])

  return (
    <>
      <DistrictGrounds
        districtArcs={districtArcs}
        districts={districts}
        colorOf={getDistrictColor}
      />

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
