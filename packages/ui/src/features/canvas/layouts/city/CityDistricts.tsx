/**
 * CityDistricts Component
 *
 * Renders the hierarchical city: files as land plots, with classes and functions as
 * buildings on them. Plots and small buildings are drawn in batches; labels and signs are
 * shown only near the camera.
 */

import { useMemo } from 'react'
import { XRayBuilding } from '../../views/XRayBuilding'
import { FilePlots, type FilePlot } from '../../components/FilePlots'
import { NearbyLabels, type LabelItem } from '../../components/NearbyLabels'
import { BuildingLabel } from '../../components/buildings/BuildingLabel'
import { FunctionShops } from '../../components/buildings/FunctionShops'
import { SmallBuildings } from '../../components/buildings/SmallBuildings'
import {
  smallBuildingKind,
  type SmallBuildingItem,
  type SmallBuildingKind,
} from '../../components/buildings/smallBuildingUtils'
import { getBuildingConfig } from '../../components/buildingGeometry'
import { getDistrictColor } from '../../components/districtGroundUtils'
import { getSignType, getSignVisibility, renderSign } from '../../components/signs'
import { createBuildingElement } from '../../views/BuildingFactory'
import { useCanvasStore } from '../../store'
import { computeXRayWallOpacity, shouldShowXRayDetail } from '../../xrayUtils'
import type { DistrictLayout } from '../../layout/types'
import type { EncodedHeightOptions } from '../../views/heightUtils'
import type { IVMGraph, IVMNode, Position3D } from '../../../../shared/types'
import { LabelText } from '../../components/labels/LabelText'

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

interface PlacedNode {
  node: IVMNode
  position: Position3D
}

/** Labels of the buildings that are drawn in batches. All others bring their own. */
const BATCH_LABELS = {
  function: { color: '#ffffff', fontSize: 0.25, gap: 0.4 },
  variable: { color: '#d4a574', fontSize: 0.25, gap: 0.3 },
  enum: { color: '#c4b5fd', fontSize: 0.25, gap: 0.3 },
  interface: { color: '#94a3b8', fontSize: 0.35, gap: 0.5 },
}

const shortName = (text: string) => text.split('/').pop() ?? text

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
  const isXRayMode = xrayCamera !== null
  const xrayOpacity = useCanvasStore((s) => s.xrayOpacity)
  const lodLevel = useCanvasStore((s) => s.lodLevel)
  const encoding = useCanvasStore((s) => s.citySettings.heightEncoding)

  const { plots, functions, others } = useMemo(() => {
    const plots: FilePlot[] = []
    const functions: PlacedNode[] = []
    const others: PlacedNode[] = []
    districts.forEach((district) => {
      const color = getDistrictColor(district.id)
      for (const block of district.blocks) {
        plots.push({ block, color })
        for (const { nodeId, localPosition } of block.children) {
          const node = nodeMap.get(nodeId)
          if (!node) continue
          const position = {
            x: block.position.x + localPosition.x,
            y: block.position.y + localPosition.y,
            z: block.position.z + localPosition.z,
          }
          ;(node.type === 'function' ? functions : others).push({ node, position })
        }
      }
    })
    return { plots, functions, others }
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

  const labels = useMemo(() => {
    if (lodLevel < 2) return []
    const items: LabelItem[] = plots.map(({ block }) => ({
      id: `plot-${block.fileId}`,
      position: block.position,
      render: () => (
        <LabelText
          position={[
            block.position.x,
            block.position.y + 0.05,
            block.position.z + block.footprint.depth / 2 + 0.3,
          ]}
          fontSize={0.4}
          color="#ffffff"
          anchorX="center"
          anchorY="top"
          outlineWidth={0.02}
          outlineColor="#000000"
        >
          {shortName(block.fileId)}
        </LabelText>
      ),
    }))
    if (isXRayMode) return items

    for (const { node, position } of [...functions, ...others]) {
      const signType = getSignType(node)
      const kind = nestedTypeMap.has(node.id) ? null : smallBuildingKind(node)
      const hasSign = getSignVisibility(signType, lodLevel)
      // There are many small buildings, so their name is drawn once: on the sign if there is one
      const smallLabel = kind && !hasSign ? BATCH_LABELS[kind] : null
      const label = node.type === 'function' ? BATCH_LABELS.function : smallLabel
      const { height } = getBuildingConfig(node, {
        encoding,
        incomingEdgeCount: incomingEdgeCounts.get(node.id) ?? 0,
      }).geometry
      const name = shortName(node.metadata.label ?? node.id)
      items.push({
        id: `building-${node.id}`,
        position,
        render: () => (
          <>
            {label && (
              <BuildingLabel
                position={[position.x, position.y + height + label.gap, position.z]}
                fontSize={label.fontSize}
                color={label.color}
                anchorX="center"
                anchorY="bottom"
                outlineWidth={0.02}
                outlineColor="#000000"
              >
                {name}
              </BuildingLabel>
            )}
            {renderSign({
              key: `sign-${node.id}`,
              signType,
              text: name,
              position: { x: position.x, y: position.y + height + 1.5, z: position.z },
              visible: hasSign,
            })}
          </>
        ),
      })
    }
    return items
  }, [plots, functions, others, lodLevel, isXRayMode, encoding, incomingEdgeCounts, nestedTypeMap])

  return (
    <>
      <FilePlots plots={plots} />
      {labels.length > 0 && <NearbyLabels items={labels} />}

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
