/**
 * What the conformance tests need to run the real react-three-fiber: only the graphics card is
 * replaced. Shared by the suites that every skin must pass.
 */

import { act, Component, type ReactNode } from 'react'
import { type ReconcilerRoot, type RootStore } from '@react-three/fiber'
import * as THREE from 'three'

export const renderer = {
  render: () => {},
  setSize: () => {},
  setPixelRatio: () => {},
  shadowMap: {},
  xr: { addEventListener: () => {}, removeEventListener: () => {} },
} as unknown as THREE.WebGLRenderer

export type Handler = 'onClick' | 'onDoubleClick'
/** The handlers react-three-fiber keeps with an object */
export const handlersOf = (object: THREE.Object3D) =>
  (
    object as unknown as {
      __r3f?: { handlers: Partial<Record<Handler, (event: object) => void>> }
    }
  ).__r3f?.handlers

/** Keeps the first error a skin throws while drawing */
class Catch extends Component<{ onError: (error: Error) => void; children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error) {
    this.props.onError(error)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

/** Draws the element and returns the scene and what it is seen with. Fails if drawing throws. */
export async function drawIn(
  root: ReconcilerRoot<HTMLCanvasElement>,
  element: ReactNode
): Promise<{ scene: THREE.Scene; camera: THREE.Camera; r3f: RootStore }> {
  const errors: Error[] = []
  let r3f: RootStore | undefined
  await act(() => {
    r3f = root.render(<Catch onError={(error) => errors.push(error)}>{element}</Catch>)
    return Promise.resolve()
  })
  // Labels and animations wait for the first frame
  await act(() => {
    r3f?.getState().advance(1)
    return Promise.resolve()
  })
  if (errors[0]) throw errors[0]
  if (!r3f) throw new Error('Nothing was drawn')
  const state = r3f.getState()
  return { scene: state.scene, camera: state.camera, r3f }
}

/** Wide lines leave `instanceCount` at Infinity: then the graphics card draws what there is */
function countInstances(geometry: THREE.InstancedBufferGeometry): number {
  const available = Object.values(geometry.attributes).flatMap((attribute) => {
    if (attribute instanceof THREE.InstancedBufferAttribute) return [attribute.count]
    const isInstanced =
      attribute instanceof THREE.InterleavedBufferAttribute &&
      attribute.data instanceof THREE.InstancedInterleavedBuffer
    return isInstanced ? [attribute.count] : []
  })
  return Math.min(geometry.instanceCount, ...available)
}

/** Corners of all visible geometry. Text is not counted. */
export function countCorners(scene: THREE.Scene): number {
  let corners = 0
  scene.traverseVisible((object) => {
    const { geometry } = object as Partial<THREE.Mesh>
    if (!geometry) return
    const copies =
      object instanceof THREE.InstancedMesh
        ? object.count
        : geometry instanceof THREE.InstancedBufferGeometry
          ? countInstances(geometry)
          : 1
    corners += (geometry.getAttribute('position')?.count ?? 0) * copies
  })
  return corners
}
