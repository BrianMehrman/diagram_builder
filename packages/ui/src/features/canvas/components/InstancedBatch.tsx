/**
 * InstancedBatch Component
 *
 * Draws many copies of one shape in a single draw call. Each copy has its own position,
 * size and color; they all share the material passed as children. Drawing thousands of
 * separate meshes was the main limit on frame rate.
 */

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'

export interface BatchInstance {
  id: string
  position: [number, number, number]
  scale: [number, number, number]
  color: string
  /** A turn as a quaternion; none when left out */
  rotation?: [number, number, number, number]
}

interface InstancedBatchProps {
  geometry: THREE.BufferGeometry
  instances: BatchInstance[]
  /** Shared material; keep its color white so instance colors show unchanged */
  children: ReactNode
  onSelect?: (id: string) => void
  onOpen?: (id: string) => void
  onHover?: (id: string | null) => void
}

export function InstancedBatch(props: InstancedBatchProps) {
  const { instances } = props
  // The number of copies is fixed when the mesh is created
  return instances.length > 0 ? <Batch key={instances.length} {...props} /> : null
}

function Batch({ geometry, instances, children, onSelect, onOpen, onHover }: InstancedBatchProps) {
  const ref = useRef<THREE.InstancedMesh>(null)

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const matrix = new THREE.Matrix4()
    const color = new THREE.Color()
    const turn = new THREE.Quaternion()
    const place = new THREE.Vector3()
    const size = new THREE.Vector3()
    instances.forEach(({ position, scale, color: value, rotation }, index) => {
      turn.set(...(rotation ?? [0, 0, 0, 1]))
      matrix.compose(place.set(...position), turn, size.set(...scale))
      mesh.setMatrixAt(index, matrix)
      mesh.setColorAt(index, color.set(value))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [instances])

  // A mesh removed under the pointer gets no pointer-out event, so end the hover here
  const endHover = useRef<(() => void) | null>(null)
  useEffect(() => () => endHover.current?.(), [])

  const withId = (handler: ((id: string) => void) | undefined) =>
    handler && {
      handle: (event: ThreeEvent<MouseEvent>) => {
        const instance = event.instanceId === undefined ? undefined : instances[event.instanceId]
        if (!instance) return
        event.stopPropagation()
        handler(instance.id)
      },
    }
  const select = withId(onSelect)
  const open = withId(onOpen)

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, undefined, instances.length]}
      {...(select && { onClick: select.handle })}
      {...(open && { onDoubleClick: open.handle })}
      {...(onHover && {
        onPointerOver: (event: ThreeEvent<PointerEvent>) => {
          const instance = event.instanceId === undefined ? undefined : instances[event.instanceId]
          if (!instance) return
          onHover(instance.id)
          document.body.style.cursor = 'pointer'
          endHover.current = () => {
            endHover.current = null
            onHover(null)
            document.body.style.cursor = 'auto'
          }
        },
        onPointerOut: () => endHover.current?.(),
      })}
    >
      {children}
    </instancedMesh>
  )
}
