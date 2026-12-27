/**
 * RooftopGarden Component
 *
 * Renders nested types (inner classes, nested enums) as progressively
 * smaller structures stacked on top of a parent building. Each tier
 * shrinks: tier 1 = 60%, tier 2 = 40%, tier 3 = 25% of parent width.
 * If there are more than 3 tiers of nesting, a count badge shows
 * how many additional nested types are hidden.
 */

import { useEffect, useMemo } from 'react'
import type { IVMNode } from '../../../../shared/types'
import { collectNestingTiers, countOverflowChildren } from './nestedTypeUtils'
import { LabelText } from '../labels/LabelText'
import { useXRayWall } from '../../hooks/useXRayWall'
import { buildOutlineGeometry, OUTLINE_COLOR } from '../../layouts/city/xrayOutlineGeometry'

/** Scale factors for each tier relative to parent width */
const TIER_SCALES = [0.6, 0.4, 0.25]

/** Height of each rooftop tier */
export const TIER_HEIGHT = 0.8

/** Visual gap between building top and first rooftop tier */
export const ROOFTOP_GAP = 0.15

const NO_HIT = (): void => undefined

/** Color palette for tier levels */
const TIER_COLORS = ['#60a5fa', '#a78bfa', '#f472b6']

interface RooftopGardenProps {
  /** The parent node whose children are shown */
  parentNode: IVMNode
  /** Width of the parent building */
  parentWidth: number
  /** Height of the parent building (rooftop starts here) */
  parentHeight: number
  /** Nested type map from buildNestedTypeMap */
  nestedMap: Map<string, IVMNode[]>
}

export function RooftopGarden({
  parentNode,
  parentWidth,
  parentHeight,
  nestedMap,
}: RooftopGardenProps) {
  const tiers = useMemo(
    () => collectNestingTiers(parentNode.id, nestedMap, 3),
    [parentNode.id, nestedMap]
  )

  const overflowCount = useMemo(() => {
    if (tiers.length < 3) return 0
    const lastTier = tiers[2]
    if (!lastTier) return 0
    return countOverflowChildren(
      lastTier.map((n) => n.id),
      nestedMap
    )
  }, [tiers, nestedMap])

  // In x-ray the tiers are see-through like the structure under them, so they keep an outline
  const xray = useXRayWall()
  const outline = useMemo(
    () =>
      buildOutlineGeometry(
        tiers.map((_tierNodes, tierIndex) => {
          const half = (parentWidth * (TIER_SCALES[tierIndex] ?? 0.25)) / 2
          const bottom = parentHeight + ROOFTOP_GAP + TIER_HEIGHT * tierIndex
          return {
            id: `tier-${tierIndex}`,
            min: { x: -half, y: bottom, z: -half },
            max: { x: half, y: bottom + TIER_HEIGHT, z: half },
          }
        })
      ),
    [tiers, parentWidth, parentHeight]
  )
  useEffect(() => () => outline.dispose(), [outline])

  if (tiers.length === 0) return null

  let cumulativeY = parentHeight + ROOFTOP_GAP

  return (
    <group>
      {tiers.map((_tierNodes, tierIndex) => {
        const scale = TIER_SCALES[tierIndex] ?? 0.25
        const tierWidth = parentWidth * scale
        const color = TIER_COLORS[tierIndex] ?? '#f472b6'
        const y = cumulativeY + TIER_HEIGHT / 2
        cumulativeY += TIER_HEIGHT

        return (
          <mesh key={`tier-${tierIndex}`} position={[0, y, 0]}>
            <boxGeometry args={[tierWidth, TIER_HEIGHT, tierWidth]} />
            <meshStandardMaterial
              color={color}
              roughness={0.6}
              metalness={0.2}
              opacity={xray}
              key={String(xray < 1)}
              transparent={xray < 1}
              depthWrite={xray >= 1}
            />
          </mesh>
        )
      })}

      {xray < 1 && (
        <lineSegments name="xray-tier-outline" geometry={outline} raycast={NO_HIT}>
          <lineBasicMaterial color={OUTLINE_COLOR} />
        </lineSegments>
      )}

      {/* Overflow badge when >3 tiers exist */}
      {overflowCount > 0 && (
        <LabelText
          position={[0, cumulativeY + 0.3, 0]}
          fontSize={0.3}
          color="#fbbf24"
          anchorX="center"
          anchorY="bottom"
          outlineWidth={0.02}
          outlineColor="#000000"
        >
          {`+${overflowCount}`}
        </LabelText>
      )}
    </group>
  )
}
