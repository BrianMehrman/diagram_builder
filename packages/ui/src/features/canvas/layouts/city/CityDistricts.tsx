/**
 * CityDistricts Component
 *
 * Renders the hierarchical city: files as land plots, with classes and functions as
 * buildings on them. Plots and small buildings are drawn in batches; labels and signs are
 * shown only near the camera.
 */

import { useMemo } from 'react'
import { XRayBuilding } from '../../views/XRayBuilding'
import { FilePlots } from '../../components/FilePlots'
import { FunctionShops } from '../../components/buildings/FunctionShops'
import { SmallBuildings } from '../../components/buildings/SmallBuildings'
import {
  smallBuildingKind,
  type SmallBuildingItem,
  type SmallBuildingKind,
} from '../../components/buildings/smallBuildingUtils'
import { getBuildingConfig } from '../../components/buildingGeometry'
import { getDistrictColor } from '../../components/districtGroundUtils'
import { createBuildingElement } from '../../views/BuildingFactory'
import { useCanvasStore } from '../../store'
import { computeXRayWallOpacity, shouldShowXRayDetail } from '../../xrayUtils'
import type { DistrictLayout } from '../../layout/types'
import type { EncodedHeightOptions } from '../../views/heightUtils'
import type { IVMGraph, IVMNode } from '../../../../shared/types'
import { CityLabels, type NamedNode } from './CityLabels'
import { placeNodes, type PlacedNode } from './placedNodes'

/** Distance threshold for showing x-ray internal detail */
const XRAY_DETAIL_DISTANCE = 30

interface CityDistrictsProps {
  districts: DistrictLayout[]
  graph: IVMGraph
  nodeMap: Map<string, IVMNode>
  childrenByFile: Map<string, IVMNode[]>
  methodsByClass: Map<string, IVMNode[]>
  nestedTypeMap: Map<string, IVMNode[]>
  incomingEdgeCounts: Map<string, number>
  baseClassIds: Set<string>
}

/** Labels of the buildings that are drawn in batches. All others bring their own. */
const BATCH_LABELS = {
  function: { color: '#ffffff', fontSize: 0.25, gap: 0.4 },
  variable: { color: '#d4a574', fontSize: 0.25, gap: 0.3 },
  enum: { color: '#c4b5fd', fontSize: 0.25, gap: 0.3 },
  interface: { color: '#94a3b8', fontSize: 0.35, gap: 0.5 },
}

export function CityDistricts({
  districts,
  graph,
  nodeMap,
  childrenByFile,
  methodsByClass,
  nestedTypeMap,
  incomingEdgeCounts,
  baseClassIds,
}: CityDistrictsProps) {
  // Follow the camera only in x-ray mode; otherwise every movement re-renders the whole city
  const xrayCamera = useCanvasStore((s) => (s.isXRayMode ? s.camera.position : null))
  const xrayOpacity = useCanvasStore((s) => s.xrayOpacity)
  const lodLevel = useCanvasStore((s) => s.lodLevel)
  const encoding = useCanvasStore((s) => s.citySettings.heightEncoding)

  const { plots, functions, others } = useMemo(() => {
    const { plots, placed } = placeNodes(districts, nodeMap, getDistrictColor)
    const isFunction = ({ node }: PlacedNode) => node.type === 'function'
    return {
      plots,
      functions: placed.filter(isFunction),
      others: placed.filter((item) => !isFunction(item)),
    }
  }, [districts, nodeMap])

  const shops = useMemo(
    () => functions.map(({ node, position }) => ({ id: node.id, position })),
    [functions]
  )

  const { small, single } = useMemo(() => {
    const small: Record<SmallBuildingKind, SmallBuildingItem[]> = {
      variable: [],
      enum: [],
      interface: [],
    }
    const single: PlacedNode[] = []
    for (const { node, position } of others) {
      // Types nested in an interface stand on its roof
      const kind = nestedTypeMap.has(node.id) ? null : smallBuildingKind(node)
      if (!kind) {
        single.push({ node, position })
        continue
      }
      const incomingEdgeCount = incomingEdgeCounts.get(node.id) ?? 0
      small[kind].push({
        id: node.id,
        node,
        position,
        encodingOptions: { encoding, incomingEdgeCount },
      })
    }
    return { small, single }
  }, [others, nestedTypeMap, incomingEdgeCounts, encoding])

  const named = useMemo(
    () =>
      [...functions, ...others].map(({ node, position }): NamedNode => {
        const kind = nestedTypeMap.has(node.id) ? null : smallBuildingKind(node)
        return {
          node,
          position,
          height: getBuildingConfig(node, {
            encoding,
            incomingEdgeCount: incomingEdgeCounts.get(node.id) ?? 0,
          }).geometry.height,
          labelStyle: (hasSign) => {
            if (node.type === 'function') return BATCH_LABELS.function
            // There are many small buildings, so their name is drawn once: on the sign if any
            return kind && !hasSign ? BATCH_LABELS[kind] : null
          },
        }
      }),
    [functions, others, encoding, incomingEdgeCounts, nestedTypeMap]
  )

  return (
    <>
      <FilePlots plots={plots} />
      <CityLabels plots={plots} nodes={named} />

      {xrayCamera ? (
        [...functions, ...others].map(({ node, position }) => {
          const distance = Math.hypot(
            xrayCamera.x - position.x,
            xrayCamera.y - position.y,
            xrayCamera.z - position.z
          )
          return (
            <XRayBuilding
              key={node.id}
              node={node}
              position={position}
              children={childrenByFile.get(node.id) ?? []}
              xrayOpacity={computeXRayWallOpacity(true, xrayOpacity)}
              showDetail={shouldShowXRayDetail(true, distance, XRAY_DETAIL_DISTANCE)}
            />
          )
        })
      ) : (
        <>
          <FunctionShops shops={shops} graph={graph} />
          {(['variable', 'enum', 'interface'] as const).map((kind) => (
            <SmallBuildings key={kind} kind={kind} items={small[kind]} graph={graph} />
          ))}
          {single.map(({ node, position }) => {
            const heightOptions: EncodedHeightOptions = {
              encoding,
              incomingEdgeCount: incomingEdgeCounts.get(node.id) ?? 0,
            }
            return createBuildingElement(
              node,
              position,
              nestedTypeMap,
              methodsByClass,
              lodLevel,
              graph,
              heightOptions,
              baseClassIds
            )
          })}
        </>
      )}
    </>
  )
}
