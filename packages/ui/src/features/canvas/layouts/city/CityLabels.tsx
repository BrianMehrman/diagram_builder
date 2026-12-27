/**
 * CityLabels Component
 *
 * The names of files and of everything on their plots, shown only near the camera.
 */

import { useMemo } from 'react'
import { BuildingLabel } from '../../components/buildings/BuildingLabel'
import type { FilePlot } from '../../components/FilePlots'
import { LabelText } from '../../components/labels/LabelText'
import { NearbyLabels, type LabelItem } from '../../components/NearbyLabels'
import { getSignType, getSignVisibility, renderSign } from '../../components/signs'
import { useCanvasStore } from '../../store'
import type { PlacedNode } from './placedNodes'

export interface LabelStyle {
  color: string
  fontSize: number
  /** Space between the top of the structure and the label */
  gap: number
}

export interface NamedNode extends PlacedNode {
  height: number
  /** How to draw the name next to the structure; null when the structure or its sign shows it */
  labelStyle: (hasSign: boolean) => LabelStyle | null
  /** External libraries have a label only, with their full name */
  isExternal?: boolean
}

const shortName = (text: string) => text.split('/').pop() ?? text

export function CityLabels({ plots, nodes }: { plots: FilePlot[]; nodes: NamedNode[] }) {
  const lodLevel = useCanvasStore((s) => s.lodLevel)
  const isXRayMode = useCanvasStore((s) => s.isXRayMode)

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

    for (const { node, position, height, labelStyle, isExternal } of nodes) {
      const signType = getSignType(node)
      const hasSign = !isExternal && getSignVisibility(signType, lodLevel)
      const label = labelStyle(hasSign)
      const fullName = node.metadata.label ?? node.id
      const name = isExternal ? fullName : shortName(fullName)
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
            {!isExternal &&
              renderSign({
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
  }, [plots, nodes, lodLevel, isXRayMode])

  return labels.length > 0 ? <NearbyLabels items={labels} /> : null
}
