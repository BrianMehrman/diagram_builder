/**
 * CoverageGlow
 *
 * Test coverage as light: every well-covered building gets a soft warm glow around its walls,
 * brighter for better coverage. Uncovered buildings and buildings without data get nothing.
 *
 * All glows are one instanced mesh with one material: one draw call and no scene lights, so the
 * cost does not grow with the city and the shaders never recompile when coverage changes.
 */

import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { buildCoverageGlow, type CoverageGlowItem } from './coverageGlowUtils'

const geometry = new THREE.BoxGeometry(1, 1, 1)
const material = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: 1,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  toneMapped: false,
})

export interface CoverageGlowProps {
  items: readonly CoverageGlowItem[]
}

const noRaycast = () => null

export function CoverageGlow({ items }: CoverageGlowProps) {
  const data = useMemo(() => buildCoverageGlow(items), [items])
  const ref = useRef<THREE.InstancedMesh>(null)

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(data.matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor = new THREE.InstancedBufferAttribute(data.colors.slice(), 3)
    mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [data])

  if (data.count === 0) return null

  return (
    // key: a different count needs a differently sized buffer
    <instancedMesh
      key={data.count}
      ref={ref}
      name="coverage-glow"
      args={[geometry, material, data.count]}
      frustumCulled={false}
      renderOrder={2}
      raycast={noRaycast}
    />
  )
}
