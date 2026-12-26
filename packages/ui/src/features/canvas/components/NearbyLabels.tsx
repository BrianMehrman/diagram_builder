/**
 * NearbyLabels Component
 *
 * Shows labels and signs only for the visible items closest to the camera. Text is the
 * most expensive thing in the city to draw, and distant text cannot be read.
 */

import { Fragment, useRef, useState, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { nearestItems } from './nearestItems'
import type { Position3D } from '../../../shared/types'

const MAX_LABELS = 120
const MAX_DISTANCE = 120
const UPDATE_INTERVAL_S = 0.2

export interface LabelItem {
  id: string
  position: Position3D
  render: () => ReactNode
}

export function NearbyLabels({ items }: { items: LabelItem[] }) {
  const [shown, setShown] = useState<LabelItem[]>([])
  const lastUpdate = useRef(-Infinity)
  const scratch = useRef({
    frustum: new THREE.Frustum(),
    matrix: new THREE.Matrix4(),
    point: new THREE.Vector3(),
  })

  useFrame(({ camera, clock }) => {
    if (clock.elapsedTime - lastUpdate.current < UPDATE_INTERVAL_S) return
    lastUpdate.current = clock.elapsedTime

    const { frustum, matrix, point } = scratch.current
    frustum.setFromProjectionMatrix(
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    )
    const isInView = ({ x, y, z }: Position3D) => frustum.containsPoint(point.set(x, y, z))
    const next = nearestItems(items, camera.position, isInView, MAX_LABELS, MAX_DISTANCE)

    const current = new Set(shown)
    if (next.length !== shown.length || next.some((item) => !current.has(item))) setShown(next)
  })

  return (
    <>
      {shown.map((item) => (
        <Fragment key={item.id}>{item.render()}</Fragment>
      ))}
    </>
  )
}
