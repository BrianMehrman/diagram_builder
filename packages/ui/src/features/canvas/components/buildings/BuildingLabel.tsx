/**
 * BuildingLabel Component
 *
 * Name label above a building. Hidden at city zoom (LOD 1): the text is too small
 * to read there, and thousands of labels were the largest cost of drawing the city.
 */

import type { ComponentProps } from 'react'
import { Text } from '@react-three/drei'
import { useCanvasStore } from '../../store'

const LABEL_MIN_LOD = 2

export function BuildingLabel(props: ComponentProps<typeof Text>) {
  const isReadable = useCanvasStore((s) => s.lodLevel >= LABEL_MIN_LOD)
  return isReadable ? <Text {...props} /> : null
}
