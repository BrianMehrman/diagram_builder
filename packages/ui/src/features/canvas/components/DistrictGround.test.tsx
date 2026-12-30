/**
 * The colored ground lies where the layout puts the files of the folder: an angle goes from +x
 * to +z. A ring turned the other way has its ground on the opposite side of the city.
 */

import { render } from '@testing-library/react'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { DistrictGround } from './DistrictGround'

/** Without a canvas the elements are plain ones, with the props as text */
const numbers = (container: HTMLElement, element: string, name: string) =>
  (container.querySelector(element)?.getAttribute(name) ?? '').split(',').map(Number)

/** The box around the fill, with the geometry and rotation the component gives it */
function fillBox(arcStart: number, arcEnd: number): THREE.Box3 {
  const { container } = render(
    <DistrictGround
      arcStart={arcStart}
      arcEnd={arcEnd}
      innerRadius={50}
      outerRadius={70}
      color="#fff"
      label="src"
    />
  )
  const ring = numbers(container, 'ringGeometry', 'args')
  const [x, y, z] = numbers(container, 'mesh', 'rotation')
  const geometry = new THREE.RingGeometry(...ring)
  geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z)))
  return new THREE.Box3().setFromBufferAttribute(
    geometry.getAttribute('position') as THREE.BufferAttribute
  )
}

describe('DistrictGround', () => {
  it.each([
    ['+x +z', 0, 1, 1],
    ['-x +z', 1, -1, 1],
    ['-x -z', 2, -1, -1],
    ['+x -z', 3, 1, -1],
  ])('fills the quarter %s, where the files are', (_name, quarter, signX, signZ) => {
    const start = (quarter * Math.PI) / 2
    const box = fillBox(start, start + Math.PI / 2)
    const center = box.getCenter(new THREE.Vector3())
    expect(center.x).toBeCloseTo(signX * 35)
    expect(center.y).toBeCloseTo(0)
    expect(center.z).toBeCloseTo(signZ * 35)
  })
})
