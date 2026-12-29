/**
 * ArchitectInterior
 *
 * What is inside a class building: the inner side of its walls, in a quiet color, so that the
 * camera inside does not look out through the city, and one room for each method. The one place
 * that draws method rooms; membrane crossing and x-ray both come here.
 */

import { useMemo } from 'react'
import * as THREE from 'three'
import type { SkinInteriorProps } from '../../skins/types'
import { MoreLabel } from '../labels/MoreLabel'
import { MethodRoom } from './MethodRoom'
import { layoutRooms } from './roomLayout'

const BOX = new THREE.BoxGeometry(1, 1, 1)
const BOX_EDGES = new THREE.EdgesGeometry(BOX)
const INNER_WALL = '#26334a'
const OUTLINE = '#94a3b8'
/** The inner walls never become as solid as the outer ones were */
const INNER_WALL_OPACITY = 0.45

export function ArchitectInterior({
  node,
  envelope,
  methods,
  hiddenCount,
  crossFade,
}: SkinInteriorProps) {
  const { min, max } = envelope
  const width = max.x - min.x
  const height = max.y - min.y
  const depth = max.z - min.z
  const rooms = useMemo(
    // The floors are those of all methods, as the bands of the building show them
    () =>
      layoutRooms(methods.length + hiddenCount, { width, height, depth }).slice(0, methods.length),
    [methods.length, hiddenCount, width, height, depth]
  )
  const top = rooms.at(-1)
  const scale: [number, number, number] = [width, height, depth]

  return (
    <group name="architect-interior" position={[(min.x + max.x) / 2, min.y, (min.z + max.z) / 2]}>
      {/* Inner side of the walls: faces that look in. Never takes a click. */}
      <mesh position={[0, height / 2, 0]} scale={scale} geometry={BOX} raycast={() => null}>
        <meshStandardMaterial
          color={INNER_WALL}
          side={THREE.BackSide}
          transparent
          depthWrite={false}
          opacity={INNER_WALL_OPACITY * crossFade}
        />
      </mesh>
      <lineSegments
        position={[0, height / 2, 0]}
        scale={scale}
        geometry={BOX_EDGES}
        raycast={() => null}
      >
        <lineBasicMaterial color={OUTLINE} transparent opacity={crossFade} />
      </lineSegments>
      {rooms.map(({ methodIndex, position, size }) => {
        const method = methods[methodIndex]
        return method ? (
          <MethodRoom
            key={method.key}
            method={method}
            targetId={method.node?.id ?? node.id}
            position={position}
            size={size}
            fade={crossFade}
          />
        ) : null
      })}
      {top && (
        <MoreLabel
          count={hiddenCount}
          what="methods"
          position={[0, top.position.y + top.size.height, top.position.z + top.size.depth / 2]}
          fontSize={0.25}
          opacity={crossFade}
        />
      )}
    </group>
  )
}
