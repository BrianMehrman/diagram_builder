/**
 * InstancedBatch Component
 *
 * Draws many copies of one shape in a single draw call. Each copy has its own position,
 * size and color; they all share the material passed as children. Drawing thousands of
 * separate meshes was the main limit on frame rate.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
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
  /** Ids drawn as nothing, for now. Changing them touches only the instances that change. */
  hidden?: ReadonlySet<string>
  /** True: the pointer goes through, to what is behind. Leave out for a batch that is always hit. */
  inert?: boolean
}

const NO_HIT = (): void => undefined
const DEFAULT_RAYCAST: THREE.InstancedMesh['raycast'] = function (
  this: THREE.InstancedMesh,
  raycaster,
  intersects
) {
  THREE.InstancedMesh.prototype.raycast.call(this, raycaster, intersects)
}

const EMPTY: ReadonlySet<string> = new Set()

export function InstancedBatch(props: InstancedBatchProps) {
  const { instances } = props
  // The number of copies is fixed when the mesh is created
  return instances.length > 0 ? <Batch key={instances.length} {...props} /> : null
}

function Batch({
  geometry,
  instances,
  children,
  onSelect,
  onOpen,
  onHover,
  hidden = EMPTY,
  inert,
}: InstancedBatchProps) {
  const ref = useRef<THREE.InstancedMesh>(null)
  // The ids that are hidden in the mesh now, to find what has to change when they change
  const applied = useRef<ReadonlySet<string>>(EMPTY)
  const latestHidden = useRef(hidden)
  latestHidden.current = hidden
  const indicesById = useMemo(() => {
    const byId = new Map<string, number[]>()
    instances.forEach(({ id }, index) => byId.set(id, [...(byId.get(id) ?? []), index]))
    return byId
  }, [instances])

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const matrix = new THREE.Matrix4()
    const color = new THREE.Color()
    const turn = new THREE.Quaternion()
    const place = new THREE.Vector3()
    const size = new THREE.Vector3()
    instances.forEach(({ id, position, scale, color: value, rotation }, index) => {
      turn.set(...(rotation ?? [0, 0, 0, 1]))
      if (latestHidden.current.has(id)) size.set(0, 0, 0)
      else size.set(...scale)
      matrix.compose(place.set(...position), turn, size)
      mesh.setMatrixAt(index, matrix)
      mesh.setColorAt(index, color.set(value))
    })
    applied.current = latestHidden.current
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [instances])

  // Hiding or showing a few instances must not compose all the others again
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh || applied.current === hidden) return
    const changed = [...hidden]
      .filter((id) => !applied.current.has(id))
      .concat([...applied.current].filter((id) => !hidden.has(id)))
    const matrix = new THREE.Matrix4()
    const turn = new THREE.Quaternion()
    for (const id of changed) {
      for (const index of indicesById.get(id) ?? []) {
        const instance = instances[index]
        if (!instance) continue
        const { position, scale, rotation } = instance
        turn.set(...(rotation ?? [0, 0, 0, 1]))
        matrix.compose(
          new THREE.Vector3(...position),
          turn,
          hidden.has(id) ? new THREE.Vector3() : new THREE.Vector3(...scale)
        )
        mesh.setMatrixAt(index, matrix)
      }
    }
    applied.current = hidden
    if (changed.length > 0) mesh.instanceMatrix.needsUpdate = true
  }, [hidden, instances, indicesById])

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
      {...(inert !== undefined && { raycast: inert ? NO_HIT : DEFAULT_RAYCAST })}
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
