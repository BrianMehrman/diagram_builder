/**
 * GardenerUnderground
 *
 * Imports and inheritance as roots. They are as deep as the city's pipes and drawn the same way.
 */

import { useMemo } from 'react'
import { UndergroundPipes, type PipeLook } from '../../components/UndergroundPipes'
import { useUndergroundEdges } from '../../layouts/city/useUndergroundEdges'
import type { SkinLayerProps } from '../types'
import { edgeRandom, growRoot } from './edgeCurves'

/** Light, because the soil is drawn over them */
export const ROOT_COLORS = {
  imports: '#f0dcb4',
  depends_on: '#f0dcb4',
  extends: '#ff8a4c',
  inherits: '#ff8a4c',
  implements: '#e0b3f0',
}

export function GardenerUnderground({ graph }: SkinLayerProps) {
  const roots = useUndergroundEdges(graph)
  const { rootPath } = graph.metadata
  const look = useMemo(
    (): PipeLook => ({
      colors: ROOT_COLORS,
      defaultColor: ROOT_COLORS.imports,
      route: ({ edgeType, source, target, sourcePosition, targetPosition }) =>
        growRoot(sourcePosition, targetPosition, edgeRandom(edgeType, source, target, rootPath)),
    }),
    [rootPath]
  )
  return roots.length > 0 ? <UndergroundPipes pipes={roots} look={look} /> : null
}
