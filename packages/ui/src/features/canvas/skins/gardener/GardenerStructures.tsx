/**
 * GardenerStructures
 *
 * The garden: folders are soil, files are beds, and everything in a file is a plant. Uses the
 * same layout, sizes, labels and signs as the city; only the shapes and colors differ.
 */

import { useMemo } from 'react'
import { getBuildingConfig } from '../../components/buildingGeometry'
import { getMethodCount } from '../../components/buildings/floorBandUtils'
import { collectNestingTiers } from '../../components/buildings/nestedTypeUtils'
import { FilePlots } from '../../components/FilePlots'
import { useDistrictMap } from '../../hooks/useDistrictMap'
import { relativeId } from '../../layout/engines/layoutKeys'
import { seededRandom } from '../../layout/seededRandom'
import { CityLabels, type LabelStyle, type NamedNode } from '../../layouts/city/CityLabels'
import { DistrictGrounds } from '../../layouts/city/DistrictGrounds'
import { placeNodes } from '../../layouts/city/placedNodes'
import { useCityFiltering } from '../../layouts/city/useCityFiltering'
import { useCityLayout } from '../../layouts/city/useCityLayout'
import { useCanvasStore } from '../../store'
import { buildIncomingEdgeCounts, detectBaseClasses } from '../../views/inheritanceUtils'
import type { SkinLayerProps } from '../types'
import { BED_COLOR, getSoilColor, plantKind, plantLook } from './plantKinds'
import { toPlantItem } from './plantItems'
import { Plants } from './Plants'
import { growBlossoms, growPlant } from './treeGeometry'

/** The same size as the city's buildings for external libraries */
const STANDING_STONE = { width: 1.2, height: 2 }
const NESTING_LEVELS = 3
const LABEL: LabelStyle = { color: '#e7f5df', fontSize: 0.3, gap: 0.3 }

export function GardenerStructures({ graph }: SkinLayerProps) {
  const encoding = useCanvasStore((s) => s.citySettings.heightEncoding)
  const { positions, districtArcs, districts } = useCityLayout()
  const { externalNodes, methodsByClass, nodeMap } = useCityFiltering(graph, positions, districts)
  const { nestedTypeMap } = useDistrictMap(graph.nodes)
  const { rootPath } = graph.metadata

  const { plots, placed } = useMemo(
    () => placeNodes(districts, nodeMap, () => BED_COLOR),
    [districts, nodeMap]
  )

  const { plants, named } = useMemo(() => {
    const incomingEdgeCounts = buildIncomingEdgeCounts(graph.edges)
    const baseClassIds = detectBaseClasses(graph.edges)
    const libraries = externalNodes.flatMap((node) => {
      const position = positions.get(node.id)
      return position ? [{ node, position }] : []
    })

    const all = [...placed, ...libraries].map(({ node, position }) => {
      const isBaseClass = baseClassIds.has(node.id)
      const kind = plantKind(node, isBaseClass)
      const isExternal = kind === 'standingStone'
      const size = isExternal
        ? STANDING_STONE
        : getBuildingConfig(
            node,
            { encoding, incomingEdgeCount: incomingEdgeCounts.get(node.id) ?? 0 },
            isBaseClass
          ).geometry
      const plant = growPlant(
        kind,
        size,
        methodsByClass.get(node.id)?.length ?? getMethodCount(node),
        seededRandom(relativeId(node.id, rootPath))
      )
      const nesting = nestedTypeMap.has(node.id)
        ? collectNestingTiers(node.id, nestedTypeMap, NESTING_LEVELS).length
        : 0
      const name: NamedNode = {
        node,
        position,
        height: size.height,
        labelStyle: (hasSign) => (hasSign ? null : LABEL),
        isExternal,
      }
      const look = plantLook(node, kind)
      return {
        item: toPlantItem(node.id, position, look, plant, growBlossoms(size, nesting)),
        name,
      }
    })
    return { plants: all.map(({ item }) => item), named: all.map(({ name }) => name) }
  }, [
    graph.edges,
    externalNodes,
    positions,
    placed,
    encoding,
    methodsByClass,
    nestedTypeMap,
    rootPath,
  ])

  return (
    <>
      <DistrictGrounds districtArcs={districtArcs} districts={districts} colorOf={getSoilColor} />
      <FilePlots plots={plots} />
      <CityLabels plots={plots} nodes={named} />
      <Plants plants={plants} graph={graph} />
    </>
  )
}
