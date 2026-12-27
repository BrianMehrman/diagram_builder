/**
 * GardenerAtmosphere
 *
 * Test coverage as fireflies: the better a plant is tested, the more of them. The other
 * indicators change the plants themselves (see `PlantHealth`).
 */

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useIndicators } from '../../layouts/city/useIndicators'
import { relativeId } from '../../layout/engines/layoutKeys'
import type { SkinLayerProps } from '../types'
import { placeFireflies } from './fireflies'

/** Points are squares; this makes them soft and round */
function createGlowTexture(): THREE.DataTexture {
  const size = 32
  const data = new Uint8Array(size * size * 4).fill(255)
  for (let i = 0; i < size * size; i++) {
    const x = ((i % size) + 0.5) / (size / 2) - 1
    const y = (Math.floor(i / size) + 0.5) / (size / 2) - 1
    data[i * 4 + 3] = 255 * Math.min(1, 2 * Math.max(0, 1 - Math.hypot(x, y)))
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.needsUpdate = true
  return texture
}
const GLOW = createGlowTexture()

export function GardenerAtmosphere({ graph }: SkinLayerProps) {
  const { covered } = useIndicators(graph)
  const { rootPath } = graph.metadata

  const swarm = useMemo(() => {
    const places = covered.flatMap(({ node, building, coverage }) =>
      placeFireflies(building, coverage, relativeId(node.id, rootPath))
    )
    if (places.length === 0) return null
    return new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.Float32BufferAttribute(places.flat(), 3)
    )
  }, [covered, rootPath])
  useEffect(() => () => swarm?.dispose(), [swarm])

  if (!swarm) return null
  return (
    <points name="fireflies" geometry={swarm}>
      <pointsMaterial
        map={GLOW}
        color="#ffe27a"
        size={0.4}
        transparent
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </points>
  )
}
