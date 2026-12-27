/**
 * GardenerStructures
 *
 * The garden: folders are soil, files are beds, and everything in a file is a plant. Uses the
 * same layout, sizes, labels and signs as the city; only the shapes and colors differ.
 */

import { useMemo } from 'react'
import { getBuildingConfig } from '../../components/buildingGeometry'
import { collectNestingTiers } from '../../components/buildings/nestedTypeUtils'
import { getSignType, getSignVisibility } from '../../components/signs'
import { FilePlots } from '../../components/FilePlots'
import { useDistrictMap } from '../../hooks/useDistrictMap'
import { relativeId } from '../../layout/engines/layoutKeys'
import { seededRandom } from '../../layout/seededRandom'
import { methodsByParent } from '../../interior/methodIndex'
import { CityLabels, type LabelStyle, type NamedNode } from '../../layouts/city/CityLabels'
import { DistrictGrounds } from '../../layouts/city/DistrictGrounds'
import { placeNodes } from '../../layouts/city/placedNodes'
import { useCityFiltering } from '../../layouts/city/useCityFiltering'
import { useCityLayout } from '../../layouts/city/useCityLayout'
import { useIndicators, type MarkedNode } from '../../layouts/city/useIndicators'
import { useCanvasStore } from '../../store'
import { buildIncomingEdgeCounts, detectBaseClasses } from '../../views/inheritanceUtils'
import type { SkinLayerProps } from '../types'
import {
  BED_COLOR,
  getSoilColor,
  isLeafy,
  plantKind,
  plantLook,
  STANDING_STONE,
} from './plantKinds'
import { HEALTHY, toPlantItem } from './plantItems'
import { plantMethodCount } from './plantGrowth'
import { Plants } from './Plants'
import { growBlossoms, growFruits, growPlant } from './treeGeometry'

const NESTING_LEVELS = 3
const LABEL: LabelStyle = { color: '#e7f5df', fontSize: 0.3, gap: 0.3 }

export function GardenerStructures({ graph }: SkinLayerProps) {
  const encoding = useCanvasStore((s) => s.citySettings.heightEncoding)
  const { positions, districtArcs, districts } = useCityLayout()
  const { externalNodes, nodeMap } = useCityFiltering(graph, positions, districts)
  // The layout has no methods; the leaves of a tree are counted from the full graph
  const fullGraph = useCanvasStore((s) => s.parseResult?.graph ?? graph)
  const { nestedTypeMap } = useDistrictMap(graph.nodes)
  const { rootPath } = graph.metadata
  const { churned, deprecated, complex } = useIndicators(graph)
  const showsFruit = useCanvasStore((s) => getSignVisibility('marquee', s.lodLevel))

  const { plots, placed } = useMemo(
    () => placeNodes(districts, nodeMap, () => BED_COLOR),
    [districts, nodeMap]
  )

  // How the plants grow does not depend on the indicators, which change with the camera distance
  const grown = useMemo(() => {
    const incomingEdgeCounts = buildIncomingEdgeCounts(graph.edges)
    const baseClassIds = detectBaseClasses(graph.edges)
    const libraries = externalNodes.flatMap((node) => {
      const position = positions.get(node.id)
      return position ? [{ node, position }] : []
    })

    return [...placed, ...libraries].map(({ node, position }) => {
      const isBaseClass = baseClassIds.has(node.id)
      const kind = plantKind(node, isBaseClass)
      const size =
        kind === 'standingStone'
          ? STANDING_STONE
          : getBuildingConfig(
              node,
              { encoding, incomingEdgeCount: incomingEdgeCounts.get(node.id) ?? 0 },
              isBaseClass
            ).geometry
      const key = relativeId(node.id, rootPath)
      const plant = growPlant(
        kind,
        size,
        plantMethodCount(node, methodsByParent(fullGraph).get(node.id)),
        seededRandom(key)
      )
      const nesting = nestedTypeMap.has(node.id)
        ? collectNestingTiers(node.id, nestedTypeMap, NESTING_LEVELS).length
        : 0
      return {
        node,
        position,
        kind,
        height: size.height,
        plant,
        blossoms: growBlossoms(size, nesting),
        fruits: isLeafy(kind) ? growFruits(plant, seededRandom(`fruit ${key}`)) : [],
      }
    })
  }, [graph.edges, externalNodes, positions, placed, encoding, fullGraph, nestedTypeMap, rootPath])

  const plants = useMemo(() => {
    const idsOf = (marked: MarkedNode[]) => new Set(marked.map(({ node }) => node.id))
    const [bare, fresh] = [idsOf(deprecated), idsOf(churned)]
    const blight = new Map(
      complex.flatMap(({ nodeIds, opacity }) => nodeIds.map((id) => [id, opacity] as const))
    )
    return grown.map(({ node, position, kind, plant, blossoms, fruits }) => {
      const health = isLeafy(kind)
        ? {
            isBare: bare.has(node.id),
            hasNewGrowth: fresh.has(node.id),
            blight: blight.get(node.id) ?? 0,
            // Where the city has the sign of an exported symbol
            fruits: showsFruit && getSignType(node) === 'marquee' ? fruits : [],
          }
        : HEALTHY
      return toPlantItem(node.id, position, plantLook(node, kind), plant, blossoms, health)
    })
  }, [grown, churned, deprecated, complex, showsFruit])

  const named = useMemo(
    () =>
      grown.map(
        ({ node, position, kind, height }): NamedNode => ({
          node,
          position,
          height,
          labelStyle: (hasSign) => (hasSign ? null : LABEL),
          isExternal: kind === 'standingStone',
        })
      ),
    [grown]
  )

  return (
    <>
      <DistrictGrounds districtArcs={districtArcs} districts={districts} colorOf={getSoilColor} />
      <FilePlots plots={plots} />
      <CityLabels plots={plots} nodes={named} />
      <Plants plants={plants} graph={graph} />
    </>
  )
}
