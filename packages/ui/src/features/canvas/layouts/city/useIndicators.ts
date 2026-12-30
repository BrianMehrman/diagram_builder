/**
 * What the indicators mark, for every skin. They show from LOD 3, each behind its own toggle in
 * `atmosphereOverlays`. A node without the data is never marked: missing data means "unknown".
 */

import { useMemo } from 'react'
import { getTestCoverage } from '../../components/atmosphere/coverageLightingUtils'
import { computeCraneThreshold, shouldShowCrane } from '../../components/atmosphere/craneUtils'
import { isDeprecated } from '../../components/atmosphere/deprecatedUtils'
import {
  findSmogDistricts,
  groupNodesByDistrict,
  type SmogDistrict,
} from '../../components/atmosphere/smogUtils'
import { getDrawnBuilding, type DrawnBuilding } from '../../components/buildings/drawnBuilding'
import { useCanvasStore } from '../../store'
import { buildIncomingEdgeCounts, detectBaseClasses } from '../../views/inheritanceUtils'
import { useCityFiltering } from './useCityFiltering'
import { useCityLayout } from './useCityLayout'
import type { IVMGraph, IVMNode, Position3D } from '../../../../shared/types'

/** Node types that represent buildings (cranes, lighting, deprecated apply to these) */
const BUILDING_TYPES = new Set(['class', 'function', 'interface', 'abstract_class'])

export interface MarkedNode {
  node: IVMNode
  position: Position3D
  /** The box the structure of this node fills */
  building: DrawnBuilding
}

export interface Indicators {
  /** Among the 10% that change most */
  churned: MarkedNode[]
  deprecated: MarkedNode[]
  /** Every node with a known test coverage, also a low one */
  covered: Array<MarkedNode & { coverage: number }>
  /** The folders with the most complex code, and the ids of what is in them */
  complex: Array<SmogDistrict & { nodeIds: string[] }>
}

const NONE: Indicators = { churned: [], deprecated: [], covered: [], complex: [] }

export function useIndicators(graph: IVMGraph): Indicators {
  const overlays = useCanvasStore((s) => s.citySettings.atmosphereOverlays)
  const isNear = useCanvasStore((s) => s.lodLevel >= 3)
  const encoding = useCanvasStore((s) => s.citySettings.heightEncoding)
  const { positions, districts } = useCityLayout()
  const { internalNodes, nodeMap } = useCityFiltering(graph, positions, districts)

  return useMemo(() => {
    const { cranes, lighting, smog, deprecated } = overlays
    if (!isNear || !(cranes || lighting || smog || deprecated)) return NONE

    const incomingEdgeCounts = buildIncomingEdgeCounts(graph.edges)
    const baseClassIds = detectBaseClasses(graph.edges)
    // A very large file does not draw all it has: nothing is marked where nothing stands
    const drawn = new Set(
      districts.flatMap(({ blocks }) =>
        blocks.flatMap(({ children }) => children.map(({ nodeId }) => nodeId))
      )
    )
    const nodes = internalNodes.filter((n) => BUILDING_TYPES.has(n.type) && drawn.has(n.id))
    const mark = (node: IVMNode): MarkedNode[] => {
      const position = positions.get(node.id)
      if (!position) return []
      const building = getDrawnBuilding(node, position, {
        encodingOptions: { encoding, incomingEdgeCount: incomingEdgeCounts.get(node.id) ?? 0 },
        isBaseClass: baseClassIds.has(node.id),
      })
      return [{ node, position, building }]
    }

    const threshold = cranes ? computeCraneThreshold(nodes) : Infinity
    const nodesByDistrict: ReadonlyMap<string, IVMNode[]> = smog
      ? groupNodesByDistrict(districts, nodeMap)
      : new Map()
    return {
      churned: nodes.filter((node) => shouldShowCrane(node, threshold)).flatMap(mark),
      deprecated: deprecated ? nodes.filter(isDeprecated).flatMap(mark) : [],
      covered: lighting
        ? nodes.flatMap((node) => {
            const coverage = getTestCoverage(node)
            return coverage === null ? [] : mark(node).map((marked) => ({ ...marked, coverage }))
          })
        : [],
      complex: findSmogDistricts(
        districts.map(({ arc }) => arc),
        nodesByDistrict
      ).map((found) => ({
        ...found,
        nodeIds: (nodesByDistrict.get(found.district.id) ?? []).map(({ id }) => id),
      })),
    }
  }, [overlays, isNear, encoding, graph.edges, internalNodes, nodeMap, positions, districts])
}
